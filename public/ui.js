import { palette, sprites, stencil } from './pixels.js'
export const $ = selector => document.querySelector(selector)
const paths = {
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2c-6 6-6 14 0 20 6-6 6-14 0-20Z',
  users:'M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M9 3a4 4 0 1 1 0 8 4 4 0 1 1 0-8zM16 4a4 4 0 0 1 0 7m2 3a5 5 0 0 1 4 5v1',
  radio:'M4 5a10 10 0 0 0 0 14M7 8a6 6 0 0 0 0 8m13-11a10 10 0 0 1 0 14M17 8a6 6 0 0 1 0 8M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z',
  shield:'M12 2 3 6v5c0 5 4 9 9 11 5-2 9-6 9-11V6zM8 12l3 3 5-6',
  fire:'M12 22c-5 0-8-3-8-8 0-3 2-6 5-7-1 3 1 5 2 5 3-4 2-8 0-10 6 2 9 8 9 12 0 5-3 8-8 8z',
  flag:'M5 21V4m0 1Q9 1 14 4q3 2 7 0v10q-3 2-7 0-5-3-9 1',
  menu:'M4 6h16M4 12h16M4 18h16',
  gallery:'M4 4h16v16H4zM4 16l5-5 4 4 2-2 5 5M16 8h-1v1h1z',
  grid:'M4 3h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1V4q0-1 1-1zm11 0h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1V4q0-1 1-1zM4 14h5q1 0 1 1v5q0 1-1 1H4q-1 0-1-1v-5q0-1 1-1zm11 0h5q1 0 1 1v5q0 1-1 1h-5q-1 0-1-1v-5q0-1 1-1z',
  trophy:'M7 3h10v7a5 5 0 0 1-10 0V3zm0 2H3v2a5 5 0 0 0 5 5m9-7h4v2a5 5 0 0 1-5 5m-4 3v4m-5 2h10m-8 0 1-2h4l1 2',
  history:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',
  down:'m6 9 6 6 6-6',cross:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM12 2v5m0 10v5M2 12h5m10 0h5',
  layers:'m12 3 10 5-10 5L2 8l10-5zM2 12l10 5 10-5M2 16l10 5 10-5',
  share:'M16 5a3 3 0 1 0 6 0 3 3 0 1 0-6 0zM2 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0zm14 7a3 3 0 1 0 6 0 3 3 0 1 0-6 0zM8 11l8-5M8 13l8 5',
  plus:'M5 12h14m-7-7v14',minus:'M5 12h14',
  fit:'M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  expand:'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  shrink:'M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6',
  pen:'M3 21l4.5-1L20 7.5a2.6 2.6 0 0 0-3.6-3.7L4 16.3 3 21zm11-15 4 4M4 16l4 4',
  pipette:'m10 6 8 8m-6-6 5-5a2.9 2.9 0 0 1 4 4l-5 5m-1 0-8 8-4 1 1-4 8-8',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM9 9a3 3 0 1 1 4.7 2.5Q12 12.3 12 14m0 3h.01',
  sound:'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  mute:'M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5',
  check:'m5 12 5 5L20 7',close:'M6 6l12 12M18 6 6 18',
  play:'M6 4l13 8-13 8z',pause:'M8 5v14m8-14v14',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  timer:'M20 14a8 8 0 1 1-16 0 8 8 0 0 1 16 0ZM10 2h4m-2 4V2m0 12 3-3m3-2 2-2'
}
export const icon = name => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>'
export function paintLogo(){
  for(const el of document.querySelectorAll('[data-icon]'))el.insertAdjacentHTML('afterbegin',icon(el.dataset.icon))
  $('#profile').insertAdjacentHTML('beforeend',icon('down'))
  const glyphs={
    P:['111110','110011','110011','111110','110000','110000','110000'],
    i:['11','00','11','11','11','11','11'],
    x:['000000','000000','110011','011110','001100','011110','110011'],
    o:['00000','00000','01110','11011','11011','11011','01110'],
    a:['00000','00000','11110','00011','01111','11011','01111'],
    r:['00000','00000','11011','11100','11000','11000','11000']
  }
  const logo=$('#wordmark'),ctx=logo.getContext('2d')
  const letters=Array.from('Pixora',c=>glyphs[c])
  logo.width=letters.reduce((sum,a)=>sum+a[0].length+1,-1)
  logo.height=7
  let x=0
  ctx.fillStyle='#202034'
  for(const letter of letters){
    letter.forEach((row,y)=>Array.from(row).forEach((bit,i)=>{if(bit==='1')ctx.fillRect(x+i,y,1,1)}))
    x+=letter[0].length+1
  }
}
export function picture(pattern){
  const canvas=document.createElement('canvas')
  canvas.width=pattern.w; canvas.height=pattern.h
  const ctx=canvas.getContext('2d')
  pattern.cells.forEach((color,i)=>{
    if(color===255)return
    ctx.fillStyle=palette[color];ctx.fillRect(i%pattern.w,Math.floor(i/pattern.w),1,1)
  })
  return canvas
}
export const avatarNames=['Kedi','Mantar','Yıldız','Uzaylı','Kalp','Kiraz']
export function avatar(element,id){
  element.replaceChildren(picture(stencil(sprites[avatarNames[id]])))
  element.style.background=['#ffeacc','#ffe3ea','#e3edff','#e8e1ff','#f9dfef','#dafae5'][id]
}
let toastTimer
export function toast(message,duration=2400){
  const el=$('#toast')
  el.textContent=message;el.hidden=false;clearTimeout(toastTimer)
  toastTimer=setTimeout(()=>el.hidden=true,duration)
}
export function modal(title,html){
  $('#title').textContent=title
  $('#content').innerHTML=html
  $('dialog').showModal()
}
export function dismiss(){$('dialog').close()}
$('#close').onclick=dismiss
$('dialog').onclick=e=>{
  if(e.target!==$('dialog'))return
  const b=e.target.getBoundingClientRect()
  if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dismiss()
}
let audio, audibly=localStorage.getItem('sound')!=='off'
function updateSound(){
  $('#sound').innerHTML=icon(audibly?'sound':'mute')
  $('#sound').title=audibly?'Sesi kapat':'Sesi aç'
  $('#sound').setAttribute('aria-label',$('#sound').title)
}
export function beep(success=false){
  if(!audibly || !window.AudioContext)return
  audio??=new AudioContext()
  if(audio.state==='suspended')audio.resume().catch(()=>{})
  const t=audio.currentTime,f=audio.createOscillator(),g=audio.createGain()
  f.type='square';f.frequency.value=success?540:420
  if(success)f.frequency.setValueAtTime(810,t+.075)
  g.gain.setValueAtTime(.026,t);g.gain.exponentialRampToValueAtTime(.0001,t+(success?.32:.09))
  f.connect(g);g.connect(audio.destination);f.start();f.stop(t+.33)
}
$('#sound').onclick=()=>{
  audibly=!audibly
  localStorage.setItem('sound',audibly?'on':'off');updateSound();beep()
}
updateSound()
