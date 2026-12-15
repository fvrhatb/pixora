import test from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createArena} from '../arena.js'
import {W,H,index} from '../public/pixels.js'

function setup(t){
  const db=new DatabaseSync(':memory:')
  db.exec(`
    CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT);
    CREATE TABLE mural(id INTEGER PRIMARY KEY,pixels BLOB);
    CREATE TABLE players(id INTEGER PRIMARY KEY,name TEXT,avatar INTEGER,count INTEGER,ready INTEGER);
    CREATE TABLE moves(seq INTEGER,player INTEGER,x INTEGER,y INTEGER,color INTEGER,previous INTEGER,time INTEGER);
    INSERT INTO players VALUES(1,'Bir',0,0,0),(2,'İki',0,0,0),(3,'Üç',0,0,0),(8,'Mod',0,0,0);
  `)
  let clock=10000
  const open=()=>createArena({db,now:()=>++clock,blank:true,cooldown:0,seasonMs:10000,send(){}})
  let game=open()
  t.after(()=>{game.close();db.close()})
  const p=id=>db.prepare('SELECT * FROM players WHERE id=?').get(id)
  const route=(path,id,data)=>game.route(path,'classic',p(id),new URLSearchParams(),data)
  const group=(id,name,color)=>route('clans',id,{action:'create',name,tag:name,color,logo:1}).clan
  const manage=data=>game.admin('classic',p(8),data)
  const snap=()=>game.snapshot('classic',p(1))
  return {db,p,route,group,manage,snap,get game(){return game},restart(){game.close();game=open()}}
}
test('leader ban transfers authority, clears orders and alliances, lifting ban restores only membership under the successor',t=>{
  const {route,group,manage}=setup(t)
  const a=group(1,'AX',0),b=group(3,'BX',1)
  route('clans',2,{action:'join',id:a.id})
  route('clans',1,{action:'offer',id:b.id})
  route('clans',3,{action:'accept',id:a.id})
  route('raid',1,{x:8,y:8,color:1,delay:5})
  route('watch',1,{x:8,y:8})
  assert.ok(route('task',2,{}).task)
  manage({action:'ban',player:1})
  assert.equal(route('social',1).watch,null)
  assert.equal(route('social',1).clan,null)
  assert.equal(route('social',2).clan.leader,2)
  assert.equal(route('social',2).raid,null)
  assert.ok(route('clans',3).list.every(row=>!row.deal))
  assert.throws(()=>route('clans',1,{action:'join',id:a.id}),/askıya/)
  manage({action:'unban',player:1})
  assert.equal(route('social',1).clan.id,a.id)
  assert.equal(route('social',1).clan.leader,2)
})
test('empty unused clans release colors immediately, their identifiers survive retirement',t=>{
  const {route,group,restart}=setup(t)
  const a=group(1,'AX',0)
  route('clans',1,{action:'leave'})
  assert.ok(route('clans',1).colors.includes(0))
  restart()
  assert.ok(group(2,'AX',0).id>a.id)
  assert.throws(()=>route('clans',1,{action:'join',id:a.id}))
})
test('moderation restores past owner, season closes with correct archived scores and reusable colors',t=>{
  const {route,group,manage,snap,db}=setup(t)
  const a=group(1,'AX',0)
  route('place',1,{x:4,y:5,color:1})
  route('clans',1,{action:'leave'})
  const move=route('place',2,{x:4,y:5,color:2})
  assert.ok(!route('clans',2).colors.includes(0))
  const season=snap().season.id
  manage({action:'undo',seq:move.seq,x:4,y:5,season})
  assert.equal(route('top',2).clans[0].id,a.id)
  manage({action:'end',season})
  assert.ok(route('clans',2).colors.includes(0))
  const archived=db.prepare("SELECT leaders FROM boards WHERE mode='classic' AND season=?").get(season)
  assert.equal(JSON.parse(archived.leaders).clans[0].tag,'AX')
  assert.ok(group(2,'AX',0).id>a.id)
})
test('growth repositions pixels, heat and owners, preserving latest moves after restart',t=>{
  const f=setup(t),a=f.group(1,'AX',0)
  const x=W-1,y=H-1,move=f.route('place',1,{x,y,color:3})
  f.game.expand(3)
  const state=f.snap(),pos=x+y*state.width
  assert.ok(state.width>W)
  assert.equal(Buffer.from(state.pixels,'base64')[pos],3)
  assert.equal(Buffer.from(state.heat,'base64')[pos],1)
  assert.equal(Buffer.from(state.pixels,'base64')[pos+1],index.w)
  assert.equal(f.route('top',1).clans[0].id,a.id)
  assert.equal(state.seq,move.seq)
  f.restart()
  const fresh=f.snap()
  assert.equal(fresh.pixels,state.pixels);assert.equal(fresh.heat,state.heat)
  f.manage({action:'undo',seq:move.seq,x,y,season:state.season.id})
  assert.deepEqual(f.route('top',1).clans,[])
})
test('existing suspended leaders are migrated, name reports survive renames',t=>{
  const f=setup(t),a=f.group(1,'AX',0)
  f.route('clans',2,{action:'join',id:a.id})
  const move=f.route('place',1,{x:4,y:5,color:1})
  f.route('report',2,{seq:move.seq,reason:'Saldırgan ad'})
  f.db.exec("UPDATE players SET name='Yeni' WHERE id=1; INSERT INTO bans VALUES(1,123)")
  f.restart()
  assert.equal(f.route('social',2).clan.leader,2)
  assert.equal(f.route('social',1).clan,null)
  const report=f.manage(null).reports[0]
  assert.equal(report.name,'Yeni')
  assert.equal(report.reportedName,'Bir')
})
