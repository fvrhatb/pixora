import { test } from 'node:test'
import assert from 'node:assert/strict'
import { W,H,palette } from '../public/pixels.js'
import { worldMap } from '../world.js'

function sample(map,lon,lat){
  const x=Math.floor(3+(lon+180)*294/360)
  const y=Math.floor(75-70*(0.65*lat/90+0.35*Math.sin(lat*Math.PI/180)))
  return map[y*W+x]
}
test('the atlas indexes the full board with a reusable land mask',()=>{
  const {pixels,land}=worldMap()
  assert.equal(pixels.length,W*H)
  assert.equal(land.length,pixels.length)
  assert.ok(pixels.every(color=>palette[color]))
  assert.ok(new Set(pixels).size>=20)
  assert.ok(land.every(cell=>cell===0||cell===1))
  assert.ok(land.reduce((sum,cell)=>sum+cell,0)>12000)
  const second=worldMap()
  assert.deepEqual(second,{pixels,land})
  pixels.fill(255)
  land.fill(255)
  assert.deepEqual(worldMap(),second)
})
test('the atlas keeps populated continents, polar land, seas and large lakes in the right places',()=>{
  const {land}=worldMap()
  const ground=[[-99,38],[-61,-13],[34,39],[24,2],[103,47],[135,-25],[-42,73],[24,-81],[48,-19]]
  const water=[[-140,0],[-34,17],[76,-28],[15,37],[-87.1,44.2],[51,42]]
  for(const [lon,lat] of ground)assert.equal(sample(land,lon,lat),1,'land at '+[lon,lat])
  for(const [lon,lat] of water)assert.equal(sample(land,lon,lat),0,'water at '+[lon,lat])
})
