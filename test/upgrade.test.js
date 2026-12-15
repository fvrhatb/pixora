import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {game} from '../server.js'
import {opening} from '../opening.js'

test('v1 migration retains the guest session, original artwork, move ownership and time without duplication',async()=>{
  const folder=mkdtempSync(join(tmpdir(),'park-upgrade-')), file=join(folder,'old.db')
  const db=new DatabaseSync(file),token=randomBytes(24).toString('hex')
  db.exec(`
    CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    INSERT INTO settings VALUES('cookie','park_1234');
    CREATE TABLE mural(id INTEGER PRIMARY KEY,pixels BLOB NOT NULL);
    CREATE TABLE players(id INTEGER PRIMARY KEY,token TEXT UNIQUE,name TEXT UNIQUE,avatar INTEGER,count INTEGER DEFAULT 0,ready INTEGER DEFAULT 0);
    CREATE TABLE moves(seq INTEGER PRIMARY KEY, player INTEGER REFERENCES players(id),x INTEGER,y INTEGER,color INTEGER,previous INTEGER,time INTEGER);
  `)
  const seed=opening()
  db.prepare('INSERT INTO mural VALUES(1,?)').run(seed)
  db.prepare('INSERT INTO players VALUES(1,?,?,?,?,?)').run(token,'Ada',1,1,42000)
  db.prepare('INSERT INTO moves VALUES(1,1,0,0,6,?,37000)').run(seed[0])
  db.close()
  try{
    for(let pass=0;pass<2;pass++){
      const server=game({file,now:()=>40000,blank:true,env:{}})
      server.listen(0,'127.0.0.1')
      await once(server,'listening')
      try{
        const url='http://127.0.0.1:'+server.address().port+'/api/'
        const headers={cookie:'park_1234='+token}
        const joinRes=await fetch(url+'join',{headers})
        assert.equal(joinRes.headers.get('set-cookie'),null)
        const top=await (await fetch(url+'top',{headers})).json()
        assert.equal(top.total,1);assert.equal(top.players[0].name,'Ada')
        const res=await fetch(url+'place',{headers:{...headers,'Content-Type':'application/json'},method:'POST',body:JSON.stringify({x:1,y:1,color:1})})
        assert.equal(res.status,429);assert.equal((await res.json()).ready,42000)
        const check=new DatabaseSync(file,{readOnly:true})
        assert.deepEqual(check.prepare('SELECT seed FROM boards WHERE mode=?').get('classic').seed,seed)
        assert.equal(check.prepare('SELECT token FROM players').get().token,null)
        assert.equal(check.prepare('SELECT COUNT(*) n FROM sessions').get().n,1)
        check.close()
      }finally{
        await new Promise(resolve=>{server.close(resolve);server.closeAllConnections()})
      }
    }
  }finally{rmSync(folder,{recursive:true,force:true})}
})
