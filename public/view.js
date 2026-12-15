import { W,H,palette,dimensions } from './pixels.js'
import { $,icon } from './ui.js'

const stage=$('#stage'), art=$('#art'), aim=$('#aim'), hover=$('#hover')
const ctx=$('#pixels').getContext('2d',{alpha:false})
const guide=$('#guide'),g=guide.getContext('2d')
const points=new Map()
let zoom=1, size=1, base=1, x0=0, y0=0, offsetX=0, offsetY=0, midX, midY
let drag=false,start=null,prior=null,lastTap=0
let selection=null,pattern=null,color=9
let interactive=true
export const center=()=>({
  x:Math.max(0,Math.min(W-1,Math.floor((midX-x0)/size))),
  y:Math.max(0,Math.min(H-1,Math.floor((midY-y0)/size)))
})
function coords(cell){
  const {x,y}=cell||selection||center()
  $('#xy').textContent=x+', '+y
}
export function pixel(x,y,c){
  ctx.fillStyle=palette[c];ctx.fillRect(x,y,1,1)
}
export function showMove(move){
  if(document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches)return
  const marker=document.createElement('span')
  marker.className='move'
  marker.style.left=(move.x+.5)*100/W+'%'
  marker.style.top=(move.y+.5)*100/H+'%'
  marker.style.borderColor=palette[move.color]
  art.append(marker)
  marker.onanimationend=()=>marker.remove()
}
export function setSize(width,height){
  if(W===width&&H===height)return
  dimensions(width,height)
  ctx.canvas.width=W
  ctx.canvas.height=H
  resize(false)
}
export function render(pixels){
  const data=ctx.createImageData(W,H)
  const rgba=palette.map(c=>[...c.slice(1).match(/../g).map(n=>parseInt(n,16)),255])
  for(let i=0;i<pixels.length;i++)data.data.set(rgba[pixels[i]],i*4)
  ctx.putImageData(data,0,0)
}
function marker(el,cell){
  el.hidden=!cell
  if(!cell)return
  el.style.left=(cell.x+.5)*size+'px'
  el.style.top=(cell.y+.5)*size+'px'
  el.style.width=el.style.height=Math.max(el===aim?7:3,size-2)+'px'
}
export function setSelection(cell,c=color){
  selection=cell;color=c
  marker(aim,cell);aim.style.background=palette[color]
  hover.hidden=true;coords()
}
export function setPattern(p){
  pattern=p
  layoutGuide()
}
function layoutGuide(){
  guide.hidden=!pattern
  if(!pattern)return
  const {x,y,cells,w,h}=pattern
  guide.width=w*5;guide.height=h*5
  Object.assign(guide.style,{width:w*size+'px',height:h*size+'px',left:x*size+'px',top:y*size+'px'})
  cells.forEach((c,i)=>{
    if(c===255 || pattern.done?.has(i))return
    const X=(i%w)*5,Y=Math.floor(i/w)*5
    g.fillStyle='#10152b88';g.fillRect(X,Y,5,5)
    g.fillStyle=palette[c];g.fillRect(X+1,Y+1,3,3)
  })
}
function draw(){
  size=base*zoom
  const maxX=W*size/2,maxY=H*size/2
  offsetX=Math.min(maxX,Math.max(-maxX,offsetX))
  offsetY=Math.min(maxY,Math.max(-maxY,offsetY))
  x0=Math.round(midX-maxX+offsetX)
  y0=Math.round(midY-maxY+offsetY)
  Object.assign(art.style,{left:x0+'px',top:y0+'px',width:W*size+'px',height:H*size+'px'})
  $('#lines').hidden=size<9
  $('#lines').style.backgroundSize=size+'px '+size+'px'
  $('#scale').textContent=Math.round(zoom*100)+'%'
  marker(aim,selection);hover.hidden=true;coords()
  layoutGuide()
}
function resize(first=false){
  const w=stage.clientWidth,h=stage.clientHeight
  const phone=w<=760,landscape=innerHeight<=540 && innerWidth>innerHeight
  const left=phone?14:w>1160?100:82
  const top=landscape?10:phone?72:innerHeight<=800?76:92
  const bottom=landscape?70:phone?182:w<=960?150:innerHeight<=800?99:124
  const previous=base
  base=Math.min((w-2*left)/W,Math.max(90,h-top-bottom)/H)
  midX=w/2;midY=(top+h-bottom)/2
  if(first && phone && !landscape)zoom=Math.max(1,Math.min(2.5,(h-top-bottom-32)/(H*base)))
  offsetX*=base/previous;offsetY*=base/previous
  draw()
}
export function fit(){
  zoom=1;offsetX=offsetY=0;draw()
}
export function focusCell(cell,minSize=14){
  zoom=Math.min(48/base,Math.max(zoom,minSize/base))
  offsetX=-(cell.x+.5-W/2)*base*zoom;offsetY=-(cell.y+.5-H/2)*base*zoom
  draw()
}
function zoomAt(factor,x=midX,y=midY){
  const old=zoom
  zoom=Math.max(.5,Math.min(48/base,zoom*factor))
  if(Math.abs(zoom-1)<.015)zoom=1
  offsetX=(offsetX+midX-x)*zoom/old-midX+x
  offsetY=(offsetY+midY-y)*zoom/old-midY+y
  draw()
}
function eventPoint(e){
  const b=stage.getBoundingClientRect()
  return {x:e.clientX-b.left,y:e.clientY-b.top}
}
function hit({x,y}){
  x=Math.floor((x-x0)/size); y=Math.floor((y-y0)/size)
  return x>=0&&x<W&&y>=0&&y<H?{x,y}:null
}
function pair(){
  const [a,b]=points.values()
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
}
export function allowSelection(value){interactive=value}
export function setupView(select){
  resize(true)
  window.addEventListener('resize',()=>resize())
  stage.onwheel=e=>{
    e.preventDefault()
    const {x,y}=eventPoint(e)
    zoomAt(Math.exp(-Math.sign(e.deltaY)*Math.min(0.28,Math.abs(e.deltaY)*.006)),x,y)
  }
  stage.onpointerdown=e=>{
    if(e.button!==0)return
    stage.setPointerCapture(e.pointerId)
    const p=eventPoint(e)
    points.set(e.pointerId,p)
    if(points.size===1){drag=false;start=p}
    else {drag=true;prior=pair()}
  }
  stage.onpointermove=e=>{
    const p=eventPoint(e)
    if(!points.has(e.pointerId)){
      const cell=hit(p)
      if(e.pointerType==='mouse' && interactive){
        marker(hover,cell)
        if(!selection)coords(cell)
      }
      return
    }
    const previous=points.get(e.pointerId)
    points.set(e.pointerId,p)
    if(points.size===2){
      const curr=pair()
      offsetX+=curr.x-prior.x;offsetY+=curr.y-prior.y
      zoomAt(curr.distance/prior.distance,curr.x,curr.y)
      prior=curr
    }else if(points.size===1 && (drag||Math.hypot(p.x-start.x,p.y-start.y)>5)){
      drag=true;stage.classList.add('dragging')
      offsetX+=p.x-previous.x;offsetY+=p.y-previous.y;draw()
    }
  }
  stage.onpointerleave=()=>{hover.hidden=true;coords()}
  stage.onpointerup=stage.onpointercancel=e=>{
    if(!points.delete(e.pointerId))return
    if(points.size===2)prior=pair()
    if(points.size===0){
      stage.classList.remove('dragging')
      if(drag || e.type==='pointercancel')return
      const p=eventPoint(e),cell=hit(p)
      if(!cell){if(interactive)select(null);return}
      if(!interactive){zoomAt(1.5,p.x,p.y);return}
      const picked=select(cell)
      if(picked && (size<6||Date.now()-lastTap<280))focusCell(cell,Math.max(12,size*1.6))
      lastTap=Date.now()
    }
  }
  $('#in').onclick=()=>zoomAt(1.5)
  $('#out').onclick=()=>zoomAt(1/1.5)
  $('#fit').onclick=fit
  $('#screen').hidden=!document.fullscreenEnabled
  $('#screen').onclick=async()=>{
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{fit()}
  }
  document.onfullscreenchange=()=>{
    $('#screen').innerHTML=icon(document.fullscreenElement?'shrink':'expand')
    $('#screen').title=document.fullscreenElement?'Tam ekrandan çık':'Tam ekran (F)'
  }
}
