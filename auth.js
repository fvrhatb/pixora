import { createHash, randomBytes } from 'node:crypto'

const platforms = {
  twitch: { authorize:'https://id.twitch.tv/oauth2/authorize', token:'https://id.twitch.tv/oauth2/token', user:'https://api.twitch.tv/helix/users', scope:'' },
  kick: { authorize:'https://id.kick.com/oauth/authorize', token:'https://id.kick.com/oauth/token', user:'https://api.kick.com/public/v1/users', scope:'user:read' }
}
const nonce = () => randomBytes(32).toString('base64url')
const hash = text => createHash('sha256').update(text).digest('base64url')
const ttl = 10 * 60 * 1000

function publicOrigin(raw){
  try{
    const url = new URL(raw)
    if(url.username || url.password || url.pathname!=='/' || url.search || url.hash)return null
    if(url.protocol==='https:' || (url.protocol==='http:' && ['localhost','127.0.0.1','[::1]'].includes(url.hostname)))return url
  }catch{}
  return null
}

async function getIdentity(id,config,flow,code,request){
  const platform=platforms[id]
  const body=new URLSearchParams({client_id:config.clientId,client_secret:config.secret,code,code_verifier:flow.verifier,grant_type:'authorization_code',redirect_uri:config.callback})
  const options={redirect:'error',signal:AbortSignal.timeout(12000)}
  const response=await request(platform.token,{...options,method:'POST',body})
  if(!response.ok)throw Error('Token rejected')
  const {access_token:token}=await response.json()
  if(typeof token!=='string' || !token)throw Error('Missing token')
  const headers={Authorization:'Bearer '+token}
  if(id==='twitch')headers['Client-Id']=config.clientId
  const result=await request(platform.user,{...options,headers})
  if(!result.ok)throw Error('Identity rejected')
  const {data}=await result.json()
  if(!Array.isArray(data)||data.length!==1)throw Error('Missing identity')
  const value=id==='twitch'?data[0].id:data[0].user_id
  if(typeof value==='number'&&!Number.isSafeInteger(value))throw Error('Invalid identity')
  const subject=String(value)
  if(!/^[1-9][0-9]{0,30}$/.test(subject))throw Error('Invalid identity')
  const name=id==='twitch'?data[0].display_name:data[0].name
  const displayName=typeof name==='string'?name.slice(0,80):null
  return {subject,displayName}
}

export function createAuth({db,issueSession,isBanned=()=>false,now=Date.now,env=process.env,request=fetch}){
  const origin=publicOrigin(env.PUBLIC_ORIGIN)
  const config={}
  for(const id of Object.keys(platforms)){
    const prefix=id.toUpperCase()
    const clientId=env[prefix+'_CLIENT_ID'],secret=env[prefix+'_CLIENT_SECRET']
    if(origin && clientId && secret)config[id]={clientId,secret,callback:origin.origin+'/auth/'+id+'/callback'}
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS oauth_identity(
      provider TEXT NOT NULL, subject TEXT NOT NULL, player INTEGER NOT NULL REFERENCES players(id),
      display_name TEXT, PRIMARY KEY(provider,subject), UNIQUE(player,provider)
    );
    CREATE TABLE IF NOT EXISTS oauth_pending(
      state TEXT PRIMARY KEY, binding TEXT NOT NULL, verifier TEXT NOT NULL, expires INTEGER NOT NULL,
      player INTEGER NOT NULL REFERENCES players(id), provider TEXT NOT NULL, UNIQUE(player,provider)
    );
    CREATE INDEX IF NOT EXISTS oauth_expiry ON oauth_pending(expires);
  `)
  const linked=db.prepare('SELECT provider,display_name FROM oauth_identity WHERE player=?')
  const verified=db.prepare('SELECT 1 FROM oauth_identity WHERE player=? LIMIT 1')
  const existing=db.prepare('SELECT player FROM oauth_identity WHERE provider=? AND subject=?')
  const isVerified=player=>Number.isInteger(player)&&Boolean(verified.get(player))
  function info(player){
    const links=Number.isInteger(player)?linked.all(player):[]
    return {verified:links.length>0,providers:Object.keys(platforms).map(id=>{
      const link=links.find(row=>row.provider===id)
      return {id,enabled:Boolean(config[id]),linked:Boolean(link),displayName:link?.display_name??null}
    })}
  }
  function start(res,id,player){
    const state=nonce(),binding=nonce(),verifier=nonce(),time=now()
    db.prepare('DELETE FROM oauth_pending WHERE expires<=?').run(time)
    db.prepare('INSERT OR REPLACE INTO oauth_pending VALUES(?,?,?,?,?,?)').run(hash(state),hash(binding),verifier,time+ttl,player,id)
    const target=new URL(platforms[id].authorize)
    // Kick documents a loopback URL normalization issue in its authorization page.
    const loopback=id==='kick' && origin.hostname==='127.0.0.1'?{redirect:'127.0.0.1'}:{}
    target.search=new URLSearchParams({client_id:config[id].clientId,...loopback,redirect_uri:config[id].callback,
      scope:platforms[id].scope,response_type:'code',state,code_challenge:hash(verifier),code_challenge_method:'S256'})
    res.setHeader('Set-Cookie','park_oauth_'+id+'='+binding+'; Path=/auth/'+id+'/callback; HttpOnly; SameSite=Lax; Max-Age=600'+(origin.protocol==='https:'?'; Secure':''))
    return target.href
  }
  async function finish(req,res,url,id,player){
    const state=url.searchParams.get('state')||''
    const binding=req.headers.cookie?.match(new RegExp('(?:^|;\\s*)park_oauth_'+id+'=([A-Za-z0-9_-]{43})(?:;|$)'))?.[1]
    if(!binding || !/^[A-Za-z0-9_-]{43}$/.test(state))return '/?auth=error'
    const flow=db.prepare('DELETE FROM oauth_pending WHERE state=? AND provider=? AND player=? AND binding=? RETURNING *').get(hash(state),id,player,hash(binding))
    if(!flow || flow.expires<=now())return '/?auth=error'
    if(url.searchParams.get('error')==='access_denied')return '/?auth=cancel'
    const code=url.searchParams.get('code')
    if(url.searchParams.has('error') || !code || code.length>4096)return '/?auth=error'
    const {subject,displayName}=await getIdentity(id,config[id],flow,code,request)
    db.exec('SAVEPOINT oauth_login')
    try{
      const saved=existing.get(id,subject)
      const target=saved?.player??player
      if(isBanned(player)||isBanned(target))throw Error('Player unavailable')
      if(saved){
        if(target!==player && isVerified(player))throw Error('Account conflict')
        db.prepare('UPDATE oauth_identity SET display_name=? WHERE provider=? AND subject=?').run(displayName,id,subject)
      }else{
        db.prepare('INSERT INTO oauth_identity VALUES(?,?,?,?)').run(id,subject,player,displayName)
      }
      issueSession(res,target,req)
      db.exec('RELEASE oauth_login')
    }catch(e){
      db.exec('ROLLBACK TO oauth_login; RELEASE oauth_login')
      throw e
    }
    return '/?auth=ok'
  }
  async function handle(req,res,url,p){
    if(!url.pathname.startsWith('/auth/'))return false
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    const match=/^\/auth\/(twitch|kick)\/(start|callback)$/.exec(url.pathname)
    if(!match || req.method!=='GET'){
      res.writeHead(match?405:404);res.end();return true
    }
    const [,id,action]=match
    let location='/?auth=error'
    if(config[id] && req.headers.host?.toLowerCase()===origin.host.toLowerCase() && p?.id && !isBanned(p.id)){
      try{
        if(action==='callback')location=await finish(req,res,url,id,p.id)
        else if(!['cross-site','same-site'].includes(req.headers['sec-fetch-site']) &&
                (!req.headers.origin||req.headers.origin===origin.origin))location=start(res,id,p.id)
      }catch{
        // Sensitive provider responses and callback URLs must stay out of logs and redirects.
        location='/?auth=error'
      }
    }
    res.writeHead(303,{Location:location});res.end();return true
  }
  return {info,isVerified,handle}
}
