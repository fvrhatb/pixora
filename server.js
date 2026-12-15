import { createServer } from 'node:http'
import { randomBytes, randomInt, timingSafeEqual, createHash } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync, writeFileSync, createReadStream, statSync, existsSync } from 'node:fs'
import { basename, dirname, extname, resolve, join } from 'node:path'
import { networkInterfaces } from 'node:os'
import { fileURLToPath } from 'node:url'
import { createArena, GameError, check } from './arena.js'
import { createAuth } from './auth.js'

const root = dirname(fileURLToPath(import.meta.url))
const mime = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2'}
const emit = (res,event,data) => res.write('event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n')
function json(res,status,body){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(body))
}
async function bodyOf(req){
  let body=''
  req.setEncoding('utf8')
  for await(const part of req){
    body+=part
    if(body.length>8192) return null
  }
  try {return JSON.parse(body)} catch {return null}
}

export function game({file=':memory:',cooldown=5000,blank=false,now=Date.now,
  seasonMs=72*3600000,limits=true,adminKey='',videoDir=null,env=process.env}={}){
  if(file!==':memory:')mkdirSync(dirname(file),{recursive:true})
  const db = new DatabaseSync(file)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS mural(id INTEGER PRIMARY KEY, pixels BLOB NOT NULL);
    CREATE TABLE IF NOT EXISTS players(
      id INTEGER PRIMARY KEY, token TEXT UNIQUE, name TEXT UNIQUE, avatar INTEGER,
      count INTEGER DEFAULT 0, ready INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS moves(
      seq INTEGER PRIMARY KEY, player INTEGER REFERENCES players(id), x INTEGER, y INTEGER,
      color INTEGER, previous INTEGER, time INTEGER);
    CREATE INDEX IF NOT EXISTS lookup ON moves(x,y,seq);
    CREATE INDEX IF NOT EXISTS points ON players(count DESC, id);
  `)
  // Cookies ignore port numbers. Give each saved world a different cookie.
  db.prepare("INSERT OR IGNORE INTO settings VALUES('cookie',?)").run('park_'+randomBytes(6).toString('hex'))
  const cookie=db.prepare("SELECT value FROM settings WHERE key='cookie'").get().value
  const sessionPattern=new RegExp('(?:^|;\\s*)'+cookie+'=([a-f0-9]{48})(?:;|$)')

  const hash=value=>createHash('sha256').update(value).digest()
  const clients=new Map(),budgets=new Map(),assets=new Map()
  const audience={world:new Map(),classic:new Map()}
  const online=mode=>audience[mode].size
  function send(event,data,mode){
    const bytes='event: '+event+'\ndata: '+JSON.stringify(data)+'\n\n'
    for(const [stream,session] of clients){
      if(mode&&mode!==session.mode)continue
      if(!stream.write(bytes)&&stream.writableLength>256000)stream.destroy()
    }
  }
  const arena=createArena({db,now,blank,cooldown,seasonMs,videoDir,send})
  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,player INTEGER,expires INTEGER);
    CREATE INDEX IF NOT EXISTS session_expiry ON sessions(expires);
  `)
  const insert=db.prepare('INSERT INTO sessions VALUES(?,?,?)')
  const expiry=365*86400000
  const digest=t=>hash(t).toString('hex')
  // Old guest cookies remain valid without storing the original bearer tokens.
  const old=db.prepare('SELECT id,token FROM players WHERE token IS NOT NULL').all()
  if(old.length){
    db.exec('BEGIN')
    for(const row of old)insert.run(digest(row.token),row.id,now()+expiry)
    db.exec('UPDATE players SET token=NULL; COMMIT')
  }
  const getPlayer=db.prepare(`SELECT p.id,p.name,p.avatar,p.count,p.ready FROM players p
    JOIN sessions s ON s.player=p.id WHERE s.hash=? AND s.expires>?`)
  function issueSession(res,id,req){
    const token=randomBytes(24).toString('hex'),old=req.headers.cookie?.match(sessionPattern)?.[1]
    if(old)db.prepare('DELETE FROM sessions WHERE hash=?').run(digest(old))
    insert.run(digest(token),id,now()+expiry)
    res.setHeader('Set-Cookie',cookie+'='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=31536000'+(env.PUBLIC_ORIGIN?.startsWith('https://')?'; Secure':''))
  }
  const auth=createAuth({db,issueSession,now,isBanned:arena.banned,env})
  const verifiedOnly=env.VERIFIED_ONLY==='1'
  if(verifiedOnly&&!auth.info(0).providers.some(provider=>provider.enabled))throw Error('Doğrulanmış hesap modu için Twitch veya Kick ayarları gerekli.')
  function allowed(req,key,n){
    if(!limits)return true
    const ip=(env.TRUST_PROXY==='1' && req.headers['x-real-ip'])||req.socket.remoteAddress
    const id=ip+'|'+key
    if(!budgets.has(id)||budgets.get(id).end<=now())budgets.set(id,{end:now()+60000,count:0})
    return ++budgets.get(id).count<=n
  }
  const counts=new Map()
  function presence(mode){
    // Coalesce churn during a streamer influx; single-client joins stay immediate.
    if(online(mode)<10){send('online',online(mode),mode);return}
    if(!counts.has(mode))counts.set(mode,setTimeout(()=>{
      counts.delete(mode);send('online',online(mode),mode)
    },400))
  }
  function subscribe(mode,res,p,token){
    const users=audience[mode]
    check((users.get(p.id)||0)<6,'Çok fazla açık sekme.',429)
    users.set(p.id,(users.get(p.id)||0)+1)
    if(mode==='classic')arena.expand(online(mode))
    const state=arena.snapshot(mode,p)
    const authData=auth.info(p.id)
    res.writeHead(200,{'Content-Type':'text/event-stream','Connection':'keep-alive','X-Accel-Buffering':'no'})
    clients.set(res,{id:p.id,mode,session:digest(token)})
    res.on('close',()=>{
      clients.delete(res)
      if(users.get(p.id)===1)users.delete(p.id)
      else users.set(p.id,users.get(p.id)-1)
      presence(mode)
    })
    emit(res,'board',{...state,auth:authData,verifiedOnly,banned:arena.banned(p.id)})
    presence(mode)
  }
  let beats=0
  const pulse=setInterval(()=>{
    try{
      arena.rotate()
      if(++beats%15)return
      if(beats%3600===0)db.prepare('DELETE FROM sessions WHERE expires<=?').run(now())
      for(const [stream] of clients)stream.write(': connected\n\n')
      for(const [key,entry] of budgets)if(entry.end<=now())budgets.delete(key)
    }catch(e){console.error(e.message)}
  },1000)
  pulse.unref()
  async function handle(req,res){
    res.setHeader('Cache-Control','no-store')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Referrer-Policy','same-origin')
    res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'")
    const url=new URL(req.url,'http://localhost'),path=url.pathname,q=url.searchParams
    const get=req.method==='GET'
    if(get&&path==='/healthz')return json(res,200,{ok:true})
    if(!path.startsWith('/api/')&&!path.startsWith('/auth/')){
      check(get||req.method==='HEAD','Geçersiz yöntem.',405)
      const asset=path==='/'?'/index.html':path
      check(/^\/(files\/)?[a-z0-9.-]+$/i.test(asset)&&mime[extname(asset)],'Bulunamadı.',404)
      const file=root+'/public'+asset
      let data
      try{
        const modified=statSync(file).mtimeMs
        if(assets.get(asset)?.modified!==modified)assets.set(asset,{modified,bytes:readFileSync(file)})
        data=assets.get(asset).bytes
      }catch{throw new GameError('Bulunamadı.',404)}
      res.writeHead(200,{'Content-Type':mime[extname(asset)]})
      return res.end(data)
    }
    const token=req.headers.cookie?.match(sessionPattern)?.[1]
    const lookup=()=>token&&getPlayer.get(digest(token),now())
    if(path.startsWith('/auth/')){
      check(allowed(req,'auth',60),'Çok fazla giriş isteği.',429)
      return auth.handle(req,res,url,lookup())
    }
    check(req.headers['sec-fetch-site']!=='cross-site' && (!req.headers.origin||
      ['http://'+req.headers.host,'https://'+req.headers.host,env.PUBLIC_ORIGIN].includes(req.headers.origin)),'Erişime izin verilmedi.',403)
    check(get||(req.method==='POST'&&req.headers['content-type']?.split(';')[0]==='application/json'),'JSON gerekli.',415)
    const data=get?null:await bodyOf(req)
    if(!get)check(data&&typeof data==='object'&&!Array.isArray(data),'İstek okunamadı.')
    const p=lookup(),mode=q.get('mode')||'classic',action=path.slice(5)
    check(['classic','world'].includes(mode),'Oyun modu geçersiz.')
    arena.rotate()
    if(get&&action==='overlay'){
      check(allowed(req,'obs',1200),'Çok sık yenilendi.',429)
      return json(res,200,arena.overlay(mode,Number(q.get('clan')),online(mode)))
    }
    if(get&&action==='join'){
      if(!p){
        check(allowed(req,'join',25),'Çok fazla yeni oyuncu. Bir dakika sonra tekrar dene.',429)
        const avatar=randomInt(6),name=['Pati','Boncuk','Yıldız','Maviş','Çilek','Kiraz'][avatar]
        const id=db.prepare('INSERT INTO players(avatar) VALUES(?)').run(avatar).lastInsertRowid
        let nickname=name+String(id).padStart(3,'0')
        const used=db.prepare('SELECT 1 FROM players WHERE name=?')
        while(used.get(nickname))nickname=name+randomBytes(4).toString('hex')
        db.prepare('UPDATE players SET name=? WHERE id=?').run(nickname,id)
        issueSession(res,id,req)
      }
      return json(res,200,{ok:true})
    }
    check(p,'Oturum bulunamadı. Sayfayı yenile.',401)
    if(get&&action==='live')return subscribe(mode,res,p,token)
    if(!get&&action==='logout'){
      check(auth.isVerified(p.id),'Misafir oturumu kaybedilemez.')
      const current=digest(token)
      db.prepare('DELETE FROM sessions WHERE hash=?').run(current)
      res.setHeader('Set-Cookie',cookie+'=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0')
      json(res,200,{ok:true})
      for(const [stream,client] of clients)if(client.session===current)stream.end()
      return
    }
    if(get&&action==='video'){
      const video=arena.videoPath(Number(q.get('id')),mode)
      check(video,'Video henüz hazır değil.',404)
      const size=statSync(video.path).size,range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
      const start=range?Number(range[1]):0,end=range?.[2]?Math.min(size-1,Number(range[2])):size-1
      check(start<=end,'Geçersiz aralık.',416)
      res.writeHead(range?206:200,{'Content-Type':video.type,'Accept-Ranges':'bytes','Content-Length':end-start+1,
        ...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+size}:{})})
      const stream=createReadStream(video.path,{start,end})
      stream.on('error',()=>res.destroy());res.on('close',()=>stream.destroy())
      return stream.pipe(res)
    }
    if(action==='admin'){
      const key=req.headers['x-park-key']||''
      if(!adminKey||!timingSafeEqual(hash(key),hash(adminKey))){
        check(allowed(req,'admin',10),'Çok fazla deneme.',429)
        throw new GameError('Yönetici anahtarı geçersiz.',403)
      }
      return json(res,200,arena.admin(mode,p,data))
    }
    if(!get){
      check(!arena.banned(p.id),'Bu hesap askıya alındı.',403)
      check(!verifiedOnly||auth.isVerified(p.id),'Oynamak için Twitch veya Kick ile giriş yap.',403)
      check(allowed(req,'writes',300)&&allowed(req,'account-'+p.id,90),'Çok fazla istek. Bir dakika sonra dene.',429)
      if(['clans','profile','raid','report'].includes(action))check(allowed(req,'social-'+p.id,20),'Çok fazla değişiklik.',429)
      if(action==='profile'){
        const name=typeof data.name==='string'?data.name.trim().normalize('NFC'):''
        check(/^[\p{L}\p{N}_-]{2,16}$/u.test(name)&&Number.isInteger(data.avatar)&&data.avatar>=0&&data.avatar<6,'2–16 harf, sayı, kısa çizgi veya alt çizgi kullan.')
        check(!db.prepare('SELECT id FROM players WHERE name=? AND id!=?').get(name,p.id),'Bu ad alınmış. Başka bir ad dene.',409)
        db.prepare('UPDATE players SET name=?,avatar=? WHERE id=?').run(name,data.avatar,p.id)
        send('profile',{id:p.id,avatar:data.avatar,name})
        return json(res,200,lookup())
      }
    }else check(allowed(req,'read',3000),'Çok fazla istek.',429)
    return json(res,200,arena.route(action,mode,p,q,data))
  }
  const server=createServer((req,res)=>handle(req,res).catch(e=>{
    if(res.headersSent)return res.destroy()
    if(e instanceof GameError)return json(res,e.status,{error:e.message,...e.extra})
    console.error(e.message)
    json(res,500,{error:'Sunucu hatası.'})
  }))
  server.on('close',()=>{
    clearInterval(pulse)
    for(const timer of counts.values())clearTimeout(timer)
    arena.close();db.close()
  })
  return server
}

if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const lan=process.argv.includes('--lan')
  const port=Number(process.env.PORT||(lan?3318:3317)), host=process.env.HOST||(lan?'0.0.0.0':'127.0.0.1')
  const cooldown=Number(process.env.COOLDOWN_MS||5000)
  if(!Number.isSafeInteger(cooldown)||cooldown<1000)throw new Error('COOLDOWN_MS en az 1000 olmalı.')
  const file=process.env.DB_PATH||resolve(root,lan?'data/lan.db':'data/park.db')
  const directory=dirname(resolve(file))
  const archiveName=basename(file)==='park.db'?'park':basename(file)==='lan.db'?'lan':'db-'+Buffer.from(basename(file)).toString('hex')
  let adminKey=process.env.ADMIN_KEY
  if(!adminKey && file!==':memory:'){
    mkdirSync(directory,{recursive:true})
    const path=join(directory,archiveName==='park'?'admin.key':archiveName+'.admin.key')
    if(!existsSync(path))writeFileSync(path,randomBytes(24).toString('base64url'),{mode:0o600,flag:'wx'})
    adminKey=readFileSync(path,'utf8').trim()
  }
  if(adminKey&&adminKey.length<16)throw Error('ADMIN_KEY en az 16 karakter olmalı.')
  const server=game({file,adminKey,videoDir:file===':memory:'?null:join(directory,'videos',archiveName),
    cooldown,blank:process.env.BLANK==='1'})
  server.on('error',err=>{
    if(err.code!=='EADDRINUSE')throw err
    console.error('Bu port zaten kullanılıyor. '+port+' numaralı portta çalışan sunucuyu kontrol et.')
    process.exitCode=1
  })
  server.listen(port,host,()=>{
    const current=server.address().port
    console.log('Pixora http://'+(host==='0.0.0.0'?'127.0.0.1':host)+':'+current)
    if(lan && host==='0.0.0.0'){
      for(const nic of Object.values(networkInterfaces()).flat()){
        if(!nic.internal && nic.family==='IPv4')console.log('Aynı ağdan katılmak için http://'+nic.address+':'+current)
      }
    }
  })
}
