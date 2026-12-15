import { W, H, index } from './public/pixels.js'
import { landRuns } from './world-data.js'

const landMask = new Uint8Array(W*H)
landRuns.split('\n').forEach((line,y)=>{
  if(!line)return
  const runs=line.split(',').map(Number)
  for(let i=0;i<runs.length;i+=2){
    const start=y*W + runs[i]
    landMask.fill(1,start,start+runs[i+1])
  }
})

function tile(x,y){
  return [3+(x+180)*294/360, 75-70*(0.65*y/90 + 0.35*Math.sin(y*Math.PI/180))]
}
function hash(x,y){
  const mixed=Math.imul(187905769,x) ^ Math.imul(1136930381,y)
  const bits=Math.imul(mixed ^ (mixed>>>13),1274126177)
  return ((bits ^ (bits>>>16))>>>0)/4294967295
}
function noise(x,y){
  const a=Math.floor(x), b=Math.floor(y)
  const u=x-a,v=y-b
  const s=u*u*(3-2*u), t=v*v*(3-2*v)
  const top=hash(a,b)*(1-s)+hash(a+1,b)*s
  const bottom=hash(a,b+1)*(1-s)+hash(a+1,b+1)*s
  return top*(1-t)+bottom*t
}

const arid = [
  [-113,32,16,12], [-69,-25,8,19], [13,23,34,15], [46,25,14,12],
  [69,23,10,10], [65,43,17,9], [100,43,18,8], [136,-26,22,11], [23,-24,13,9]
].map(([lon,lat,rx,ry])=>[...tile(lon,lat),rx,ry])
const humid = [
  [-65,-6,29,19], [22,1,23,14], [105,6,28,16], [-88,14,15,11], [125,46,23,15], [28,55,25,9],
  [-90,46,28,13], [149,-19,12,15]
].map(([lon,lat,rx,ry])=>[...tile(lon,lat),rx,ry])
const chains = [
  [[-153,62],[-125,53],[-121,43],[-109,34],[-105,22]],
  [[-76,8],[-78,-10],[-71,-22],[-70,-38],[-72,-51]],
  [[-5,41],[8,46],[29,46],[46,42],[63,34],[77,33],[86,28],[91,30],[101,28]],
  [[69,43],[83,46],[103,50],[118,54]],
  [[9,61],[17,68],[26,69]],
  [[35,13],[38,2],[35,-12],[29,-24]],
  [[149,-20],[151,-29],[148,-37]],
  [[167,-46],[174,-41]],
  [[138,36],[141,42],[143,49]]
].map(chain=>chain.map(([x,y])=>tile(x,y)))

function ellipse(x,y,fields){
  let strength=0
  for(const [cx,cy,rx,ry] of fields){
    const d=((x-cx)/rx)**2+((y-cy)/ry)**2
    strength=Math.max(strength,1-d)
  }
  return strength
}
function mountain(x,y){
  let best=Infinity
  for(const chain of chains){
    for(let i=1;i<chain.length;i++){
      const [px,py]=chain[i-1],[nx,ny]=chain[i]
      const dx=nx-px,dy=ny-py
      const t=Math.max(0,Math.min(1,((x-px)*dx+(y-py)*dy)/(dx*dx+dy*dy)))
      best=Math.min(best,(x-px-dx*t)**2+(y-py-dy*t)**2)
    }
  }
  return Math.max(0,1-Math.sqrt(best)/7)
}
function coastDistance(seek){
  const distance=new Uint8Array(W*H).fill(99)
  for(let i=0;i<distance.length;i++)if(landMask[i]===seek)distance[i]=0
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){
    const i=y*W+x
    if(x)distance[i]=Math.min(distance[i],distance[i-1]+1)
    if(y)distance[i]=Math.min(distance[i],distance[i-W]+1)
  }
  for(let y=H-1;y>=0;y--)for(let x=W-1;x>=0;x--){
    const i=y*W+x
    if(x<W-1)distance[i]=Math.min(distance[i],distance[i+1]+1)
    if(y<H-1)distance[i]=Math.min(distance[i],distance[i+W]+1)
  }
  return distance
}
const toWater=coastDistance(0),toLand=coastDistance(1)

function ocean(x,y,depth,n){
  if(depth===1)return index.M
  if(depth<=4)return index.A
  const ice=Math.abs(y-H/2)/75
  const current=noise(x/17,y/4)
  if(ice + current*.19>1.01)return current>.57?index.M:index.A
  if(ice + current*.17>.94 && n>.74)return index.A
  return index.a
}
function terrain(x,y,edge,n){
  const broad=noise((x+19)/14,(y+9)/12)
  const mottling=noise(x/3.3,y/3.3)
  const hot=ellipse(x,y,arid)
  const wet=ellipse(x,y,humid)
  const heights=mountain(x,y)
  if(y>126 || (y<21 && (y<16 || (x>91 && x<135)))) {
    if(edge<2 || n<.13)return index.i
    if(broad>.45 || mottling>.65)return index.J
    return index.w
  }
  if(y + broad*8 + mottling*6 < 32)return mottling<.6?index.m:index.M
  if(edge===1)return (hot>.27||y>54&&y<94)&&n>.26?index.e:index.G
  if(heights>.48 && heights + mottling*.42 + n*.2>.93){
    if(heights+mottling*.32>1.04)return n>.45?index.J:index.u
    return mottling<.44?index.h:index.s
  }
  if(hot+mottling*.33>.6)return (broad*.26+n*.23+mottling*.5>.55)?index.s:index.Y
  if(hot+mottling*.3>.42)return n<.12?index.s:index.l
  if(wet+broad*.37+mottling*.18>.57)return n<.23||mottling<.4?index.G:index.g
  return broad>.48 || mottling>.53?index.L:index.l
}

function decorate(pixels){
  function paint(x,y,color){
    if(x<0||y<0||x>=W||y>=H)return
    const i=y*W+x
    if(!landMask[i] && toLand[i]>3)pixels[i]=index[color]
  }
  function draw(x,y,rows){
    rows.forEach((row,dy)=>Array.from(row,(ink,dx)=>{
      if(ink!=='.')paint(x+dx,y+dy,ink)
    }))
  }
  for(let y=12;y<H-8;y++){
    for(let x=7;x<W-7;x++){
      if(toLand[y*W+x]<7)continue
      const chance=hash(x+520,y+254)
      if(chance>.993){
        draw(x,y,['..MM....','AA..AAA.'])
      }else if(chance<.002){
        draw(x,y,['iii..'])
      }
    }
  }
  // Compass and the two boats belong to the illustration. Their tiles remain water.
  draw(24,70,[
    '........Z.Z........',
    '........ZZZ........',
    '........Z.Z........',
    '.........J.........',
    '.........Z.........',
    '........ZZZ........',
    '........ZJZ........',
    '....i...ZJZ...i....',
    '......ZZZJZZZ......',
    '...iZZiJJZJAiZZi...',
    '......ZZZAZZZ......',
    '....i...ZAZ...i....',
    '........ZAZ........',
    '........ZZZ........',
    '.........Z.........',
    '.........i.........'
  ])
  draw(122,71,[
    '......d....',
    '.....wd....',
    '....wwdi...',
    '...wwwdJi..',
    '..wwwwdJii.',
    '......d....',
    '.CcccccccC.',
    '..ChhhhCC..',
    'iAAiiiAAAii'
  ])
  draw(215,108,[
    '....d.E....',
    '....dEE....',
    '...wd......',
    '..wwd......',
    '.wwwdA.....',
    '....d......',
    '.CRrrrrRR..',
    '..CCCCCC...',
    'AAiiiiiiAA.'
  ])
}

const base=new Uint8Array(W*H)
for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x
  const n=hash(x+300,y+150)
  base[i]=landMask[i]?terrain(x,y,toWater[i],n):ocean(x,y,toLand[i],n)
}
decorate(base)

export function worldMap(){
  return {pixels:base.slice(),land:landMask.slice()}
}
