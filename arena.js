import { randomBytes } from 'node:crypto'
import { join } from 'node:path'
import { mkdirSync, existsSync } from 'node:fs'
import { W, H, palette, index } from './public/pixels.js'
import { worldMap } from './world.js'
import { opening } from './opening.js'
import { renderTimelapse } from './timelapse.js'

const modes=['classic','world']
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max
const encode=b=>Buffer.from(b).toString('base64')
const clanColors=[0,1,2,3,4,5,6,7,8,9,10,11,12,13,14,19,20,23,24,26,27,30,32,33,34,36,38,39,40,43,44,45,46,48,49,50,51]
export class GameError extends Error {
  constructor(message,status=400,extra={}){super(message);this.status=status;this.extra=extra}
}
export function check(value,message,status=400,extra){
  if(!value)throw new GameError(message,status,extra)
}
function extend(pixels,w,h,newW,newH,fill=0){
  const result=new pixels.constructor(newW*newH)
  if(fill)result.fill(fill)
  for(let i=0;i<h;i++)result.set(pixels.subarray(i*w,i*w+w),i*newW)
  return result
}
export function createArena({db,now,blank,cooldown,seasonMs,videoDir,send}){
  const statements=new Map()
  function sql(query){
    if(!statements.has(query))statements.set(query,db.prepare(query))
    return statements.get(query)
  }
  function atomic(fn){
    db.exec('BEGIN IMMEDIATE')
    try{const result=fn();db.exec('COMMIT');return result}
    catch(e){db.exec('ROLLBACK');throw e}
  }
  const {pixels:world,land}=worldMap()
  const art=blank?new Uint8Array(W*H).fill(index.w):opening()
  const boards={},tasks=new Map()
  let closed=false,queue=Promise.resolve()
  db.exec(`
    CREATE TABLE IF NOT EXISTS seasons(id INTEGER PRIMARY KEY,started INTEGER,ends INTEGER,closed INTEGER);
    CREATE TABLE IF NOT EXISTS boards(season INTEGER,mode TEXT,width INTEGER,height INTEGER,seed BLOB,final BLOB,
        leaders TEXT,video TEXT,PRIMARY KEY(season,mode));
    CREATE TABLE IF NOT EXISTS actions(season INTEGER,mode TEXT,seq INTEGER,player INTEGER,x INTEGER,y INTEGER,color INTEGER,
        previous INTEGER,time INTEGER,clan INTEGER,prevClan INTEGER,undo INTEGER DEFAULT 0,PRIMARY KEY(season,mode,seq));
    CREATE INDEX IF NOT EXISTS cell_actions ON actions(season,mode,x,y,seq);
    CREATE TABLE IF NOT EXISTS scores(season INTEGER,mode TEXT,player INTEGER,count INTEGER,PRIMARY KEY(season,mode,player));
    CREATE INDEX IF NOT EXISTS ranking ON scores(season,mode,count DESC,player);
    CREATE TABLE IF NOT EXISTS clans(id INTEGER PRIMARY KEY,name TEXT UNIQUE,tag TEXT UNIQUE,color INTEGER,logo INTEGER,leader INTEGER,code TEXT UNIQUE);
    CREATE TABLE IF NOT EXISTS archived_clans(id INTEGER PRIMARY KEY,name TEXT,tag TEXT,color INTEGER,logo INTEGER);
    CREATE TABLE IF NOT EXISTS suspended_members(player INTEGER PRIMARY KEY,clan INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS members(player INTEGER PRIMARY KEY,clan INTEGER);
    CREATE INDEX IF NOT EXISTS membership ON members(clan);
    CREATE TABLE IF NOT EXISTS deals(a INTEGER,b INTEGER,sender INTEGER,accepted INTEGER DEFAULT 0,PRIMARY KEY(a,b));
    CREATE TABLE IF NOT EXISTS raids(clan INTEGER,mode TEXT,x INTEGER,y INTEGER,color INTEGER,starts INTEGER,ends INTEGER,
        pattern TEXT,PRIMARY KEY(clan,mode));
    CREATE TABLE IF NOT EXISTS watches(player INTEGER,mode TEXT,x INTEGER,y INTEGER,PRIMARY KEY(player,mode));
    CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY,season INTEGER,mode TEXT,seq INTEGER,reporter INTEGER,reason TEXT,
        resolved INTEGER DEFAULT 0,UNIQUE(season,mode,seq,reporter));
    CREATE TABLE IF NOT EXISTS bans(player INTEGER PRIMARY KEY,time INTEGER);
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,time INTEGER,action TEXT,subject INTEGER);
  `)
  if(!sql('PRAGMA table_info(reports)').all().some(column=>column.name==='reportedName')){
    db.exec('ALTER TABLE reports ADD COLUMN reportedName TEXT')
  }
  const setting=k=>sql('SELECT value FROM settings WHERE key=?').get(k)?.value
  const save=(k,v)=>sql('INSERT OR REPLACE INTO settings VALUES(?,?)').run(k,String(v))
  const paused=()=>setting('pause')==='on'
  const banned=id=>!!sql('SELECT 1 FROM bans WHERE player=?').get(id)
  function newSeason(start,first=false){
    const id=sql('INSERT INTO seasons(started,ends) VALUES(?,?)').run(start,start+seasonMs).lastInsertRowid
    const insert=sql('INSERT INTO boards(season,mode,width,height,seed) VALUES(?,?,?,?,?)')
    insert.run(id,'classic',W,H,first?(sql('SELECT pixels FROM mural WHERE id=1').get()?.pixels||art):art)
    insert.run(id,'world',W,H,world)
    if(first){
      sql("INSERT INTO actions SELECT ?,'classic',seq,player,x,y,color,previous,time,NULL,NULL,0 FROM moves").run(id)
      sql("INSERT INTO scores SELECT ?,'classic',player,COUNT(*) FROM moves GROUP BY player").run(id)
    }
    return sql('SELECT * FROM seasons WHERE id=?').get(id)
  }
  let season=sql('SELECT * FROM seasons WHERE closed IS NULL ORDER BY id DESC LIMIT 1').get()||atomic(()=>newSeason(now(),true))
  const moveFields='m.seq,m.player,m.x,m.y,m.color,m.previous,m.time,m.clan,m.prevClan,m.undo,p.name,p.avatar'
  const moveBase='SELECT '+moveFields+' FROM actions m JOIN players p ON p.id=m.player WHERE m.season=? AND m.mode=? '
  function latest(mode,x,y){return sql(moveBase+'AND m.x=? AND m.y=? ORDER BY m.seq DESC LIMIT 1').get(season.id,mode,x,y)}
  function apply(b,m){
    const pos=m.x+m.y*b.width
    const old=b.owners[pos]
    if(old)b.areas.set(old,b.areas.get(old)-1)
    b.owners[pos]=m.clan||0
    if(m.clan)b.areas.set(m.clan,(b.areas.get(m.clan)||0)+1)
    b.pixels[pos]=m.color
    b.heat[pos]=Math.min(255,b.heat[pos]+1)
    b.seq=m.seq
    b.encoded=null
  }
  function load(mode){
    const {width,height,seed}=sql('SELECT width,height,seed FROM boards WHERE season=? AND mode=?').get(season.id,mode)
    const b=boards[mode]={width,height,pixels:seed,seq:0,areas:new Map(),owners:new Uint32Array(width*height),heat:new Uint8Array(width*height)}
    for(const m of sql('SELECT seq,x,y,color,clan FROM actions WHERE season=? AND mode=? ORDER BY seq').iterate(season.id,mode))apply(b,m)
  }
  modes.forEach(load)
  const member=id=>sql('SELECT c.* FROM clans c JOIN members m ON m.clan=c.id WHERE m.player=?').get(id)||null
  const clanById=id=>sql('SELECT * FROM clans WHERE id=?').get(id)
  const activeRaid=(mode,clan)=>sql('SELECT * FROM raids WHERE mode=? AND clan=? AND ends>?').get(mode,clan,now())||null
  const watched=(mode,id)=>sql('SELECT x,y FROM watches WHERE mode=? AND player=?').get(mode,id)||null
  const allies=(a,b)=>!!sql('SELECT 1 FROM deals WHERE a=? AND b=? AND accepted=1').get(Math.min(a,b),Math.max(a,b))
  const valid=(b,x,y)=>integer(x,0,b.width-1)&&integer(y,0,b.height-1)
  function clearClanCommands(id){
    sql('DELETE FROM raids WHERE clan=?').run(id)
    sql('DELETE FROM deals WHERE a=? OR b=?').run(id,id)
  }
  function retireClan(id){
    sql('INSERT INTO archived_clans SELECT id,name,tag,color,logo FROM clans WHERE id=?').run(id)
    sql('DELETE FROM suspended_members WHERE clan=?').run(id)
    clearClanCommands(id)
    sql('DELETE FROM clans WHERE id=?').run(id)
  }
  function repairLeader(id){
    const clan=clanById(id)
    if(!clan)return
    const eligible=sql('SELECT player FROM members WHERE clan=? AND player NOT IN (SELECT player FROM bans) ORDER BY player')
    const current=sql('SELECT 1 FROM members WHERE clan=? AND player=? AND player NOT IN (SELECT player FROM bans)').get(id,clan.leader)
    if(current)return
    const successor=eligible.get(id)
    clearClanCommands(id)
    sql('UPDATE clans SET leader=? WHERE id=?').run(successor?.player??null,id)
    // A later undo can restore a previous owner even when its current area is zero.
    if(!successor && !modes.some(mode=>boards[mode].areas.has(id)))retireClan(id)
  }
  function removeMember(player){
    const own=member(player)
    sql('DELETE FROM members WHERE player=?').run(player)
    if(own)repairLeader(own.id)
  }
  // Repair memberships persisted by versions that retained suspended leaders.
  atomic(()=>{
    db.exec('INSERT OR IGNORE INTO suspended_members SELECT player,clan FROM members WHERE player IN (SELECT player FROM bans)')
    db.exec('DELETE FROM members WHERE player IN (SELECT player FROM bans); DELETE FROM watches WHERE player IN (SELECT player FROM bans)')
    for(const clan of sql('SELECT id FROM clans').all())repairLeader(clan.id)
  })
  function leaders(mode){
    return Array.from(boards[mode].areas).filter(([,area])=>area>0).map(([id,area])=>{
      const {name,tag,color,logo}=clanById(id)
      return {id,name,tag,color,logo,area}
    }).sort((a,b)=>b.area-a.area||a.id-b.id)
  }
  function social(mode,p){
    const clan=member(p.id)
    return {clan,area:clan?(boards[mode].areas.get(clan.id)||0):0,watch:watched(mode,p.id),raid:clan?activeRaid(mode,clan.id):null,paused:paused()}
  }
  function snapshot(mode,p){
    const b=boards[mode]
    b.encoded??=encode(b.pixels)
    const claimed=mode==='world'?encode(Uint8Array.from(b.owners,(id,i)=>id?b.pixels[i]+1:0)):undefined
    return {mode,season,seq:b.seq,width:b.width,height:b.height,pixels:b.encoded,heat:encode(b.heat),claimed,
      land:mode==='world'?encode(land):undefined,me:p,time:now(),cooldown,...social(mode,p)}
  }
  function expand(online){
    const b=boards.classic
    const tier=[3,10,25,50,100].filter(n=>online>=n).length,w=W+60*tier,h=H+30*tier
    if(b.width>=w)return
    const row=sql("SELECT seed FROM boards WHERE season=? AND mode='classic'").get(season.id)
    const seed=extend(row.seed,b.width,b.height,w,h,index.w)
    const pixels=extend(b.pixels,b.width,b.height,w,h,index.w)
    const owners=extend(b.owners,b.width,b.height,w,h)
    const heat=extend(b.heat,b.width,b.height,w,h)
    sql("UPDATE boards SET seed=?,width=?,height=? WHERE season=? AND mode='classic'").run(seed,w,h,season.id)
    Object.assign(b,{width:w,height:h,pixels,owners,heat,encoded:null})
    for(const [key,task] of tasks)if(task.mode==='classic')tasks.delete(key)
    send('refresh',{message:'Yeni çizim alanı açıldı! '+w+' × '+h},'classic')
  }
  function scheduleVideo(id,mode){
    if(!videoDir)return
    queue=queue.then(async()=>{
      if(closed)return
      const {width,height,seed}=sql('SELECT width,height,seed FROM boards WHERE season=? AND mode=?').get(id,mode)
      const n=sql('SELECT COUNT(*) n FROM actions WHERE season=? AND mode=?').get(id,mode).n
      const moves=new Uint32Array(n)
      let cursor=0
      const chunk=sql('SELECT x,y,color FROM actions WHERE season=? AND mode=? AND seq>? ORDER BY seq LIMIT 5000')
      while(cursor<n){
        if(closed)return
        const batch=chunk.all(id,mode,cursor)
        if(!batch.length)throw Error('Eksik video karesi')
        for(const m of batch)moves[cursor++]=(m.x+width*m.y)*256+m.color
        await new Promise(resolve=>setImmediate(resolve))
      }
      mkdirSync(videoDir,{recursive:true})
      const result=await renderTimelapse({pixels:seed,moves,width,height,output:join(videoDir,id+'-'+mode)})
      if(!closed)sql('UPDATE boards SET video=? WHERE season=? AND mode=?').run(result.path.split('.').at(-1),id,mode)
    }).catch(e=>{
      console.error('Video üretilemedi',e.message)
      if(!closed)sql("UPDATE boards SET video='error' WHERE season=? AND mode=?").run(id,mode)
    })
  }
  function videoPath(id,mode){
    if(!videoDir || !integer(id,1,Number.MAX_SAFE_INTEGER)||!modes.includes(mode))return
    const ext=sql('SELECT video FROM boards WHERE season=? AND mode=?').get(id,mode)?.video
    if(!['mp4','gif','webm'].includes(ext))return
    const path=join(videoDir,id+'-'+mode+'.'+ext)
    if(existsSync(path))return {path,type:ext==='gif'?'image/gif':'video/'+ext}
  }
  if(videoDir)for(const row of sql("SELECT season,mode FROM boards WHERE final IS NOT NULL AND (video IS NULL OR video='error')").all())scheduleVideo(row.season,row.mode)
  function rotate(force=false){
    const time=now()
    if(!force&&time<season.ends)return
    const prior=season.id
    season=atomic(()=>{
      for(const mode of modes){
        const scores=leaders(mode)
        const players=sql('SELECT p.name,s.count FROM scores s JOIN players p ON s.player=p.id WHERE season=? AND mode=? ORDER BY s.count DESC,s.player LIMIT 10').all(prior,mode)
        sql('UPDATE boards SET final=?,leaders=? WHERE season=? AND mode=?').run(boards[mode].pixels,JSON.stringify({clans:scores,players,seq:boards[mode].seq}),prior,mode)
      }
      sql('UPDATE seasons SET closed=? WHERE id=?').run(Math.min(time,season.ends),prior)
      db.exec('DELETE FROM raids; DELETE FROM watches')
      for(const {id} of sql('SELECT id FROM clans WHERE NOT EXISTS (SELECT 1 FROM members WHERE clan=clans.id)').all())retireClan(id)
      return newSeason(time)
    })
    tasks.clear()
    modes.forEach(mode=>{load(mode);scheduleVideo(prior,mode)})
    send('refresh',{message:'Yeni sezon başladı. Önceki eserler galeride.'})
  }
  function top(mode,p){
    const players=sql('SELECT p.id,p.name,p.avatar,s.count FROM scores s JOIN players p ON s.player=p.id WHERE season=? AND mode=? ORDER BY s.count DESC,p.id LIMIT 50').all(season.id,mode)
    const count=sql('SELECT count FROM scores WHERE season=? AND mode=? AND player=?').get(season.id,mode,p.id)?.count
    const rank=count?sql('SELECT COUNT(*)+1 AS rank FROM scores WHERE season=? AND mode=? AND (count>? OR (count=? AND player<?))').get(season.id,mode,count,count,p.id).rank:null
    return {players,rank,total:boards[mode].seq,clans:leaders(mode)}
  }
  function place(mode,p,data,undo=false){
    const {x,y}=data,b=boards[mode],time=now()
    check(valid(b,x,y),'Geçersiz konum.')
    const pos=x+y*b.width,previous=b.pixels[pos],prevClan=b.owners[pos]||null
    const old=latest(mode,x,y)
    let clan=member(p.id)?.id||null,color=data.color
    if(!undo){
      check(time>=p.ready,'Süren henüz dolmadı.',429,{ready:p.ready,time})
      if(mode==='world'){
        check(clan,'Toprak kazanmak için önce bir klana katıl.',403)
        check(land[pos],'Yalnızca kara karelerini alabilirsin.')
        check(prevClan!==clan,'Bu kare zaten klanında.',409)
        check(!prevClan||!allies(clan,prevClan),'Bu toprak müttefikinin.',409)
        color=clanById(clan).color
      }else{
        check(integer(color,0,palette.length-1),'Geçersiz piksel.')
        check(previous!==color,'Bu piksel zaten seçtiğin renkte.',409)
      }
    }else{
      check(old && old.seq===data.seq && !old.undo,'Kare değişmiş. Listeyi yenile.',409)
      color=old.previous;clan=old.prevClan
    }
    const seq=b.seq+1,ready=undo?p.ready:time+cooldown
    const move={seq,x,y,color,previous,clan,prevClan,time,player:p.id,name:p.name,avatar:p.avatar,ready,undo:+undo}
    atomic(()=>{
      sql('INSERT INTO actions VALUES(?,?,?,?,?,?,?,?,?,?,?,?)').run(season.id,mode,seq,p.id,x,y,color,previous,time,clan,prevClan,+undo)
      if(!undo){
        sql('UPDATE players SET count=count+1,ready=? WHERE id=?').run(ready,p.id)
        sql('INSERT INTO scores VALUES(?,?,?,1) ON CONFLICT(season,mode,player) DO UPDATE SET count=count+1').run(season.id,mode,p.id)
      }else{
        sql('UPDATE reports SET resolved=1 WHERE season=? AND mode=? AND seq=?').run(season.id,mode,old.seq)
        sql('INSERT INTO audit(time,action,subject) VALUES(?,?,?)').run(time,'undo',old.seq)
      }
    })
    apply(b,move)
    tasks.delete(mode+'-'+p.id)
    move.previousPlayer=old?.player||null
    send('move',move,mode)
    return move
  }

  function clans(mode,p){
    const own=member(p.id)
    const list=sql('SELECT c.id,c.name,c.tag,c.color,c.logo,c.leader,COUNT(m.player) members FROM clans c LEFT JOIN members m ON m.clan=c.id GROUP BY c.id ORDER BY members DESC,c.id').all()
    const deals=own?sql('SELECT * FROM deals WHERE a=? OR b=?').all(own.id,own.id):[]
    for(const c of list){
      c.area=boards[mode].areas.get(c.id)||0
      if(c.id!==own?.id)c.deal=deals.find(d=>d.a===c.id||d.b===c.id)||null
    }
    const members=own?sql('SELECT p.id,p.name,p.avatar FROM players p JOIN members m ON m.player=p.id WHERE m.clan=? ORDER BY p.id LIMIT 200').all(own.id):[]
    return {own,list,members,colors:clanColors.filter(c=>!list.some(row=>row.color===c))}
  }
  function changeClan(mode,p,d){
    const own=member(p.id)
    const target=integer(d.id,1,Number.MAX_SAFE_INTEGER)?clanById(d.id):null
    if(d.action==='create'){
      check(!own,'Zaten bir klanın var.')
      const name=typeof d.name==='string'?d.name.normalize('NFC').trim():''
      const tag=typeof d.tag==='string'?d.tag.toUpperCase():''
      check(/^[\p{L}\p{N} _-]{2,20}$/u.test(name)&&/^[A-Z0-9]{2,5}$/.test(tag),'Klan adı 2–20 karakter, etiket 2–5 Latin harfi veya rakam olmalı.')
      check(integer(d.logo,0,5)&&clanColors.includes(d.color),'Bir amblem ve renk seç.')
      check(!sql('SELECT id FROM clans WHERE name=? OR tag=? OR color=?').get(name,tag,d.color),'Bu ad, etiket veya renk alınmış.',409)
      atomic(()=>{
        const id=sql('SELECT MAX(IFNULL((SELECT MAX(id) FROM clans),0),IFNULL((SELECT MAX(id) FROM archived_clans),0))+1 AS next').get().next
        sql('INSERT INTO clans(id,name,tag,color,logo,leader,code) VALUES(?,?,?,?,?,?,?)').run(id,name,tag,d.color,d.logo,p.id,randomBytes(8).toString('hex'))
        sql('INSERT INTO members VALUES(?,?)').run(p.id,id)
      })
    }else if(d.action==='join'){
      check(!own&&target,'Önce mevcut klanından ayrıl.')
      atomic(()=>{
        sql('INSERT INTO members VALUES(?,?)').run(p.id,target.id)
        if(!target.leader)repairLeader(target.id)
      })
    }else if(d.action==='leave'){
      check(own,'Bir klana üye değilsin.')
      atomic(()=>removeMember(p.id))
    }else{
      check(own?.leader===p.id,'Yalnızca klan lideri işlem yapabilir.',403)
      if(['transfer','kick'].includes(d.action)){
        check(Number.isSafeInteger(d.player)&&d.player!==p.id&&member(d.player)?.id===own.id,'Geçersiz üye.')
        if(d.action==='transfer')sql('UPDATE clans SET leader=? WHERE id=?').run(d.player,own.id)
        else sql('DELETE FROM members WHERE player=?').run(d.player)
      }else{
        check(target?.leader && target.id!==own.id,'Geçersiz klan.')
        const a=Math.min(own.id,target.id),b=Math.max(own.id,target.id)
        const deal=sql('SELECT * FROM deals WHERE a=? AND b=?').get(a,b)
        if(d.action==='offer'&&!deal)sql('INSERT INTO deals VALUES(?,?,?,0)').run(a,b,own.id)
        else if(d.action==='accept'&&deal&&!deal.accepted&&deal.sender!==own.id)
          sql('UPDATE deals SET accepted=1 WHERE a=? AND b=?').run(a,b)
        else if(d.action==='cancel'&&deal)sql('DELETE FROM deals WHERE a=? AND b=?').run(a,b)
        else throw new GameError('İttifak isteği değişti.',409)
      }
    }
    tasks.clear()
    send('social',{})
    return social(mode,p)
  }
  function startRaid(mode,p,d){
    const clan=member(p.id),b=boards[mode]
    check(clan?.leader===p.id,'Baskını yalnızca klan lideri başlatabilir.',403)
    if(d.cancel){
      sql('DELETE FROM raids WHERE mode=? AND clan=?').run(mode,clan.id)
    }else{
      const {x,y,delay}=d
      check(valid(b,x,y)&&integer(delay,5,300),'Konum veya süre geçersiz.')
      check(mode!=='world'||land[x+y*b.width],'Karada bir merkez seç.')
      const color=mode==='world'?clan.color:d.color
      check(integer(color,0,palette.length-1),'Geçersiz renk.')
      let pattern=null
      if(mode==='classic'&&d.pattern){
        const {x:a,y:c,w,h,cells}=d.pattern
        check(integer(w,1,32)&&integer(h,1,32)&&valid(b,a,c)&&valid(b,a+w-1,c+h-1)&&Array.isArray(cells)&&cells.length===w*h&&cells.every(v=>integer(v,0,palette.length-1)||v===255)&&cells.some(v=>v!==255),'Şablon geçersiz.')
        pattern=JSON.stringify({x:a,y:c,w,h,cells})
      }
      const starts=now()+delay*1000
      sql('INSERT OR REPLACE INTO raids VALUES(?,?,?,?,?,?,?,?)').run(clan.id,mode,x,y,color,starts,starts+300000,pattern)
    }
    tasks.clear()
    send('social',{clan:clan.id},mode)
    return social(mode,p)
  }
  function assignment(mode,p){
    const clan=member(p.id),raid=clan&&activeRaid(mode,clan.id)
    check(raid,'Aktif baskın yok.',409)
    const key=mode+'-'+p.id,b=boards[mode],time=now()
    const reserved=new Set()
    for(const [k,v] of tasks){
      if(v.until<=time)tasks.delete(k)
      else if(k!==key&&v.mode===mode&&v.clan===clan.id)reserved.add(v.pos)
    }
    const pattern=raid.pattern&&JSON.parse(raid.pattern)
    const cells=pattern?.cells||Array(121).fill(raid.color)
    const kind=mode==='world'
    const partners=kind?new Set(sql('SELECT a,b FROM deals WHERE accepted=1 AND (a=? OR b=?)').all(clan.id,clan.id).flatMap(d=>[d.a,d.b])):null
    let best=null,distance=Infinity,remaining=0
    for(let i=0;i<cells.length;i++){
      const x=pattern?pattern.x+i%pattern.w:raid.x+i%11-5
      const y=pattern?pattern.y+Math.floor(i/pattern.w):raid.y+Math.floor(i/11)-5
      const pos=x+y*b.width,color=cells[i]
      if(color===255||!valid(b,x,y))continue
      if(kind?(!land[pos]||b.owners[pos]===clan.id||partners.has(b.owners[pos])):b.pixels[pos]===color)continue
      remaining++
      const d=(raid.x-x)**2+(raid.y-y)**2
      if(reserved.has(pos)||d>=distance)continue
      best={x,y,color,pos};distance=d
    }
    if(best)tasks.set(key,{pos:best.pos,mode,clan:clan.id,until:Math.min(raid.ends,Math.max(raid.starts,time)+Math.max(20000,cooldown*2))})
    else tasks.delete(key)
    return {task:best,remaining,starts:raid.starts}
  }
  function overlay(mode,id,online){
    const clan=Number.isSafeInteger(id)?clanById(id):null
    const b=boards[mode],raid=clan&&activeRaid(mode,id)
    const group=clan?{name:clan.name,tag:clan.tag,area:b.areas.get(id)||0,color:clan.color,logo:clan.logo,
      members:sql('SELECT COUNT(*) n FROM members WHERE clan=?').get(id).n}:null
    return {season,time:now(),online,total:b.seq,clan:group,leaders:leaders(mode).slice(0,3),
      raid:raid?{x:raid.x,y:raid.y,starts:raid.starts,ends:raid.ends}:null}
  }
  function admin(mode,p,d){
    if(!d){
      const reports=sql(`SELECT r.id,r.season,r.mode,r.seq,r.reason,r.reportedName,m.x,m.y,m.player,p.name FROM reports r
        JOIN actions m ON m.seq=r.seq AND m.mode=r.mode AND m.season=r.season JOIN players p ON p.id=m.player
        WHERE r.resolved=0 AND r.mode=? ORDER BY r.id DESC LIMIT 100`).all(mode)
      return {paused:paused(),season,reports,recent:sql(moveBase+'ORDER BY m.seq DESC LIMIT 50').all(season.id,mode),
        bans:sql('SELECT b.player,p.name FROM bans b JOIN players p ON p.id=b.player').all(),
        audit:sql('SELECT time,action,subject FROM audit ORDER BY id DESC LIMIT 30').all()}
    }
    const {action,player,id}=d
    if(action==='pause'||action==='resume'){
      save('pause',action==='pause'?'on':'off');send('social',{})
    }else if(action==='end'||action==='undo'){
      check(d.season===season.id,'Sezon değişti.',409)
      if(action==='end')rotate(true)
      else{place(mode,p,d,true);return {ok:true}}
    }else if(action==='ban'||action==='unban'){
      check(player!==p.id && Number.isSafeInteger(player)&&sql('SELECT 1 FROM players WHERE id=?').get(player),'Geçersiz oyuncu.')
      atomic(()=>{
        if(action==='ban'){
          sql('INSERT OR REPLACE INTO bans VALUES(?,?)').run(player,now())
          sql('INSERT OR REPLACE INTO suspended_members SELECT player,clan FROM members WHERE player=?').run(player)
          removeMember(player)
          sql('DELETE FROM watches WHERE player=?').run(player)
        }else{
          sql('DELETE FROM bans WHERE player=?').run(player)
          const prior=sql('DELETE FROM suspended_members WHERE player=? RETURNING clan').get(player)
          if(prior && clanById(prior.clan) && !member(player)){
            sql('INSERT INTO members VALUES(?,?)').run(player,prior.clan)
            repairLeader(prior.clan)
          }
        }
        sql('INSERT INTO audit(time,action,subject) VALUES(?,?,?)').run(now(),action,player)
      })
      tasks.clear()
      send('social',{})
      send('restriction',{player,banned:action==='ban'})
      return {ok:true}
    }else if(action==='resolve'&&Number.isSafeInteger(id))sql('UPDATE reports SET resolved=1 WHERE id=?').run(id)
    else throw new GameError('Geçersiz yönetim işlemi.')
    sql('INSERT INTO audit(time,action,subject) VALUES(?,?,?)').run(now(),action,[player,id,d.season].find(Number.isSafeInteger)??null)
    return {ok:true}
  }
  function route(path,mode,p,q,data){
    const b=boards[mode],x=Number(q.get('x')),y=Number(q.get('y'))
    if(!data){
      if(path==='social')return social(mode,p)
      if(path==='top')return top(mode,p)
      if(path==='cell'){
        check(valid(b,x,y),'Geçersiz konum.')
        const move=latest(mode,x,y)
        if(move?.clan)move.tag=clanById(move.clan)?.tag
        return {move:move||null}
      }
      if(path==='history'){
        const last=Number(q.get('last')??b.seq)
        check(integer(last,0,b.seq),'Geçersiz hamle.')
        return {moves:sql(moveBase+'AND m.seq<=? ORDER BY m.seq DESC LIMIT 1000').all(season.id,mode,last).reverse()}
      }
      if(path==='clans')return clans(mode,p)
      if(path==='invite'){
        const group=sql('SELECT id,name,tag,color,logo FROM clans WHERE code=?').get(q.get('code'))
        check(group,'Davet bulunamadı.',404)
        return group
      }
      if(path==='gallery'){
        const page=Number(q.get('page')||0)
        check(integer(page,0,1000000),'Geçersiz sayfa.')
        const list=sql(`SELECT s.id,s.started,s.closed,b.width,b.height,b.leaders,b.video FROM boards b
          JOIN seasons s ON s.id=b.season WHERE b.mode=? AND s.closed IS NOT NULL ORDER BY s.id DESC LIMIT 7 OFFSET ?`).all(mode,page*6)
        return {more:list.length>6,items:list.slice(0,6).map(r=>({...r,leaders:JSON.parse(r.leaders)}))}
      }
      if(path==='archive'){
        const row=sql('SELECT width,height,final FROM boards WHERE season=? AND mode=? AND final IS NOT NULL').get(Number(q.get('id')),mode)
        check(row,'Sezon bulunamadı.',404)
        return {pixels:encode(row.final),width:row.width,height:row.height}
      }
    }else{
      check(!banned(p.id),'Bu hesap askıya alındı.',403)
      check(!data.season||data.season===season.id,'Sezon değişti. Yeniden seç.',409)
      if(path==='report'){
        check(integer(data.seq,1,b.seq)&&['Uygunsuz çizim','Saldırgan ad','Bot şüphesi'].includes(data.reason),'Bildirim geçersiz.')
        const target=sql(moveBase+'AND m.seq=?').get(season.id,mode,data.seq)
        check(target,'Hamle bulunamadı.',404)
        sql('INSERT OR IGNORE INTO reports(season,mode,seq,reporter,reason,reportedName) VALUES(?,?,?,?,?,?)').run(season.id,mode,data.seq,p.id,data.reason,target.name)
        return {ok:true}
      }
      if(path==='watch'){
        if(data.clear)sql('DELETE FROM watches WHERE mode=? AND player=?').run(mode,p.id)
        else{
          check(valid(b,data.x,data.y),'Geçersiz bölge.')
          sql('INSERT OR REPLACE INTO watches VALUES(?,?,?,?)').run(p.id,mode,data.x,data.y)
        }
        return social(mode,p)
      }
      check(!paused(),'Oyun yönetici tarafından duraklatıldı.',423)
      if(path==='place')return place(mode,p,data)
      if(path==='clans')return changeClan(mode,p,data)
      if(path==='raid')return startRaid(mode,p,data)
      if(path==='task')return assignment(mode,p)
    }
    throw new GameError('Bulunamadı.',404)
  }
  return {route,admin,banned,overlay,snapshot,rotate,expand,videoPath,close:()=>{closed=true}}
}
