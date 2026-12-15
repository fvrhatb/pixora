import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { game } from '../server.js'
import { opening } from '../opening.js'
import { W,H,palette,index,sprites,stencil } from '../public/pixels.js'

async function start(t,options={}){
  let time=100000
  const server=game({blank:true,now:()=>time,...options})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+'/api/'
  const close=async()=>{
    if(!server.listening)return
    server.closeAllConnections()
    await new Promise(resolve=>server.close(resolve))
  }
  t.after(close)
  async function call(path,cookie='',payload,extra={}){
    const result=await fetch(url+path,{method:payload?'POST':'GET',
      headers:{cookie,'Content-Type':'application/json',...extra},body:JSON.stringify(payload)})
    return {code:result.status,body:await result.json(),cookie:result.headers.get('set-cookie')?.split(';')[0]}
  }
  async function player(){
    const r=await call('join')
    assert.equal(r.code,200)
    return r.cookie
  }
  async function live(cookie){
    const signal=AbortSignal.timeout(5000)
    const result=await fetch(url+'live',{headers:{cookie},signal})
    const stream=result.body.pipeThrough(new TextDecoderStream()).getReader()
    let buf=''
    return async event=>{
      for(;;){
        const end=buf.indexOf('\n\n')
        if(end===-1){
          const chunk=await stream.read()
          if(chunk.done)throw Error('SSE ended')
          buf+=chunk.value
          continue
        }
        const [kind,data]=buf.slice(0,end).split('\n')
        buf=buf.slice(end+2)
        if(kind==='event: '+event)return JSON.parse(data.slice(6))
      }
    }
  }
  return {player,call,live,close,advance:ms=>time+=ms}
}

test('mural and built-in templates are deterministic and indexed',()=>{
  const initial=opening()
  assert.deepEqual(initial,opening())
  assert.equal(initial.length,W*H)
  assert.ok(initial.every(c=>palette[c]))
  assert.ok(new Set(initial).size>35)
  for(const rows of Object.values(sprites)){
    assert.ok(rows.every(r=>r.length===rows[0].length))
    assert.ok(stencil(rows).cells.every(c=>c===255||palette[c]))
  }
})
test('two clients see placement, attribution and replacement; extra tab is not a new player',async t=>{
  const {player,call,live}=await start(t)
  const a=await player(),b=await player()
  const first=await live(a)
  const initial=await first('board')
  assert.equal(initial.seq,0)
  assert.equal(Buffer.from(initial.pixels,'base64')[0],index.w)
  assert.equal(await first('online'),1)
  await live(a)
  assert.equal(await first('online'),1)
  const second=await live(b)
  assert.equal(await first('online'),2)
  const put=await call('place',a,{x:0,y:0,color:index.v})
  assert.equal(put.code,200)
  assert.deepEqual(await first('move'),put.body)
  assert.deepEqual(await second('move'),put.body)
  const other=await call('place',b,{x:0,y:0,color:index.o})
  assert.equal(other.body.previous,index.v)
  assert.deepEqual(await first('move'),other.body)
  const detail=await call('cell?x=0&y=0',a)
  assert.equal(detail.body.move.player,other.body.player)
  const top=await call('top',b)
  assert.equal(top.body.rank,2)
  assert.deepEqual(top.body.players.map(p=>p.count),[1,1])
  assert.equal(JSON.stringify(top.body).includes(a.split('=')[1]),false)
  const events=await call('history?last=1',a)
  assert.equal(events.body.moves.length,1)
  assert.equal(events.body.moves[0].previous,index.w)
})
test('cooldown survives rejoin and concurrent requests, ends at boundary',async t=>{
  const {call,player,advance}=await start(t)
  const a=await player()
  const place=x=>call('place',a,{x,y:0,color:1})
  const result=await Promise.all([place(1),place(2)])
  assert.deepEqual(result.map(r=>r.code).sort(),[200,429])
  assert.equal((await call('join',a)).cookie,undefined)
  advance(4999)
  assert.equal((await place(3)).code,429)
  advance(1)
  assert.equal((await place(3)).code,200)
  assert.equal((await call('top',a)).body.total,2)
})
test('invalid and unchanged pixels do not start a cooldown',async t=>{
  const {call,player}=await start(t)
  const a=await player()
  for(const [x,y,color] of [[-1,1,0],[1,H,1],[W,1,0],[2,.5,3],[2,3,-1],[2,3,palette.length],['1',2,3]]){
    assert.equal((await call('place',a,{x,y,color})).code,400)
  }
  assert.equal((await call('place',a,{x:1,y:1,color:index.w})).code,409)
  assert.equal((await call('place','',{x:0,y:0,color:0})).code,401)
  assert.equal((await call('place',a,{x:1,y:1,color:2},{origin:'https://example.org'})).code,403)
  assert.equal((await call('place',a,{x:W-1,y:H-1,color:0})).code,200)
})
test('profiles accept Turkish names, prevent duplicate names and reject markup',async t=>{
  const {call,player}=await start(t)
  const a=await player(),b=await player()
  const update=(who,name)=>call('profile',who,{name,avatar:4})
  assert.equal((await update(a,'Çizim_İşi')).code,200)
  assert.equal((await update(b,'Çizim_İşi')).code,409)
  assert.equal((await update(a,'<script>')).code,400)
  assert.equal((await call('profile',a,{name:'Mavi',avatar:6})).code,400)
})
test('restart restores the original mural, cooldown, edits and rank from disk',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'pixora-test-'))
  const file=join(folder,'test.db')
  try{
    const first=await start(t,{file,blank:false})
    const a=await first.player()
    const change=await first.call('place',a,{x:0,y:0,color:index.b})
    assert.equal(change.code,200)
    await first.close()
    const other=await start(t,{file,blank:true})
    try{
      const read=await other.live(a)
      const state=await read('board')
      const pixels=Buffer.from(state.pixels,'base64')
      assert.equal(pixels[0],index.b)
      assert.equal(pixels[1],opening()[1])
      assert.equal(state.me.ready,105000)
      assert.equal(state.me.count,1)
      assert.equal((await other.call('top',a)).body.rank,1)
    }finally{await other.close()}
  }finally{rmSync(folder,{recursive:true,force:true})}
})
