import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {createAuth} from '../auth.js'

async function listen(t,server){
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>new Promise(resolve=>{server.closeAllConnections();server.close(resolve)}))
  return 'http://127.0.0.1:'+server.address().port
}

async function setup(t){
  const db=new DatabaseSync(':memory:')
  t.after(()=>db.close())
  db.exec('PRAGMA foreign_keys=ON;CREATE TABLE players(id INTEGER PRIMARY KEY);INSERT INTO players VALUES(1),(2),(3)')
  const state={time:1000,bans:new Set(),requests:0,codes:new Map(),rotateError:false,mode:'success'}
  const calls=[]
  const provider=await listen(t,createServer(async(req,res)=>{
    state.requests++
    res.setHeader('Content-Type','application/json')
    if(req.method==='POST'){
      let text=''
      for await(const part of req)text+=part
      const form=new URLSearchParams(text)
      const entry=state.codes.get(form.get('code'))
      if(!entry || form.get('grant_type')!=='authorization_code' || form.get('client_id')!==entry.platform ||
        form.get('client_secret')!=='example-secret' || entry.callback!==form.get('redirect_uri') ||
        createHash('sha256').update(form.get('code_verifier')||'').digest('base64url')!==entry.challenge){
        res.statusCode=400;res.end('{}');return
      }
      res.end(JSON.stringify({access_token:'fake-'+entry.platform+'-'+entry.identity,refresh_token:'fake-refresh'}));return
    }
    const [kind,id]=(req.headers.authorization||'').replace('Bearer fake-','').split('-')
    if(state.mode==='failure'){res.statusCode=503;res.end('{}');return}
    const data=kind==='kick'?[{user_id:Number(id),name:'Ortak İsim'}]:[{id,display_name:'Ortak İsim'}]
    if(kind==='twitch')assert.equal(req.headers['client-id'],'twitch')
    res.end(JSON.stringify({data:state.mode==='malformed'?[]:data}))
  }))
  let auth
  const site=await listen(t,createServer(async(req,res)=>{
    await auth.handle(req,res,new URL(req.url,'http://localhost'),{id:Number(req.headers['x-test-player'])})
  }))
  const env={PUBLIC_ORIGIN:site,TWITCH_CLIENT_ID:'twitch',KICK_CLIENT_ID:'kick',TWITCH_CLIENT_SECRET:'example-secret',KICK_CLIENT_SECRET:'example-secret'}
  auth=createAuth({db,env,now:()=>state.time,isBanned:id=>state.bans.has(id),issueSession(res,id){
    if(state.rotateError)throw Error('session unavailable')
    calls.push(id)
    res.setHeader('Set-Cookie','test_session='+id+'; HttpOnly')
  },request:(url,opts)=>fetch(provider+new URL(url).pathname,opts)})
  async function begin(platform='kick',player=1){
    const r=await fetch(site+'/auth/'+platform+'/start',{headers:{'x-test-player':String(player)},redirect:'manual'})
    const u=new URL(r.headers.get('location'))
    const cookie=r.headers.get('set-cookie').split(';')[0]
    const callback=u.searchParams.get('redirect_uri'),stateParam=u.searchParams.get('state')
    assert.equal(u.origin,platform==='kick'?'https://id.kick.com':'https://id.twitch.tv')
    assert.equal(u.searchParams.get('code_challenge_method'),'S256')
    assert.equal(u.searchParams.get('scope'),platform==='kick'?'user:read':'')
    assert.ok(!u.href.includes('example-secret'))
    const code='code-'+stateParam
    state.codes.set(code,{callback,platform,identity:'17',challenge:u.searchParams.get('code_challenge')})
    return {state:stateParam,cookie,code,platform,player,callback}
  }
  async function finish(flow,extra={}){
    const updated={...flow,...extra}
    const query=new URLSearchParams({state:updated.state,code:updated.code})
    if(updated.error)query.set('error',updated.error)
    const r=await fetch(updated.callback+'?'+query,{headers:{cookie:updated.cookie,'x-test-player':String(updated.player)},redirect:'manual'})
    assert.equal(r.status,303)
    assert.equal(r.headers.get('referrer-policy'),'no-referrer')
    return r.headers.get('location')
  }
  return {state,begin,finish,calls,auth,db,env,site}
}

test('Twitch and Kick link in place, PKCE verifies, returning guests resume the original player',async t=>{
  const {begin,finish,state,calls,auth,db}=await setup(t)
  assert.equal(auth.isVerified(1),false)
  for(const platform of ['twitch','kick']){
    assert.equal(await finish(await begin(platform)),'/?auth=ok')
  }
  assert.ok(auth.isVerified(1))
  assert.deepEqual(auth.info(1).providers.map(x=>x.displayName),['Ortak İsim','Ortak İsim'])
  const again=await begin('twitch',2)
  assert.equal(await finish(again),'/?auth=ok')
  assert.equal(await finish(again),'/?auth=error')
  const separate=await begin('twitch',3)
  state.codes.get(separate.code).identity='19'
  assert.equal(await finish(separate),'/?auth=ok')
  assert.deepEqual(calls,[1,1,1,3])
  assert.equal(auth.isVerified(2),false)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM oauth_identity').get().n,3)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM oauth_pending').get().n,0)
})
test('state is single-use, bound to initiating browser, provider and player, expires in ten minutes',async t=>{
  const {begin,finish,state,auth}=await setup(t)
  const flow=await begin()
  assert.equal(await finish(flow,{cookie:''}),'/?auth=error')
  assert.equal(await finish(flow,{state:'z'.repeat(43)}),'/?auth=error')
  assert.equal(await finish(flow,{player:2}),'/?auth=error')
  assert.equal(await finish(flow,{callback:flow.callback.replace('kick','twitch')}),'/?auth=error')
  assert.equal(state.requests,0)
  assert.equal(await finish(flow,{error:'access_denied'}),'/?auth=cancel')
  assert.equal(await finish(flow),'/?auth=error')
  const old=await begin()
  state.time+=600000
  assert.equal(await finish(old),'/?auth=error')
  assert.equal(state.requests,0)
  assert.equal(auth.isVerified(1),false)
})
test('provider errors, session setup errors, conflicting links, and bans preserve existing identities',async t=>{
  const {begin,finish,state,auth,calls}=await setup(t)
  state.mode='failure'
  assert.equal(await finish(await begin()),'/?auth=error')
  state.mode='malformed'
  assert.equal(await finish(await begin()),'/?auth=error')
  state.mode='success';state.rotateError=true
  assert.equal(await finish(await begin()),'/?auth=error')
  assert.equal(auth.isVerified(1),false)
  state.rotateError=false
  assert.equal(await finish(await begin()),'/?auth=ok')
  const conflict=await begin()
  state.codes.get(conflict.code).identity='18'
  assert.equal(await finish(conflict),'/?auth=error')
  const guest=await begin('kick',3)
  state.bans.add(1)
  assert.equal(await finish(guest),'/?auth=error')
  assert.equal(auth.isVerified(3),false)
  assert.deepEqual(calls,[1])
})
test('unconfigured provider, insecure public origin and third-party starts are disabled',async t=>{
  const {db,site,env}=await setup(t)
  for(const options of [{},{...env,PUBLIC_ORIGIN:'http://example.com'}]){
    const auth=createAuth({db,env:options})
    assert.ok(auth.info(1).providers.every(p=>!p.enabled))
  }
  const foreign=await fetch(site+'/auth/twitch/start',{headers:{'x-test-player':'1','sec-fetch-site':'cross-site'},redirect:'manual'})
  assert.equal(foreign.headers.get('location'),'/?auth=error')
})
