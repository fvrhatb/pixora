import { W,H,palette,sprites,stencil,names } from './pixels.js'
import { $,icon,paintLogo,picture,avatar,avatarNames,modal,dismiss,toast,beep } from './ui.js'
import { mode,world,arena,setupCommunity,connected as communityReady,listen,showAuth,openClans,report,onMove,afterPlace,waitForRaid } from './community.js'
import { setSize,center,pixel,render,setupView,setSelection,focusCell,fit,setPattern,allowSelection,showMove } from './view.js'

paintLogo()
let me=null,board=null,seq=0,connected=false,busy=false,offset=0,cooldown=5000
let cell=null,color=9,picking=false,guide=null,replay=null,lookup=0
let source,toastConnection=false
const fmt=n=>n.toLocaleString('tr-TR')
const stamp=t=>new Date(t).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
const pos=c=>c.y*W+c.x
const inside=(x,y)=>Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<W&&y>=0&&y<H
const sessionTime=()=>Date.now()+offset

async function api(url,data){
  const endpoint='/api/'+url+(url.includes('?')?'&':'?')+'mode='+mode
  const res=await fetch(endpoint,data?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({season:arena.season?.id,...data})}:{})
  const answer=await res.json()
  if(!res.ok){
    if(answer.ready && me){me.ready=answer.ready;offset=answer.time-Date.now()}
    throw new Error(answer.error||'Bağlantı hatası.')
  }
  return answer
}
function profile(){
  $('#username').textContent=me.name
  avatar($('#avatar'),me.avatar)
}
function status(n){
  $('#status').classList.toggle('on',connected)
  $('#presence').textContent=connected?fmt(n)+' çevrimiçi':'Bağlanıyor…'
}
function receive(move){
  if(move.seq<=seq)return
  if(move.seq!==seq+1){connect();return}
  seq=move.seq
  board[pos(move)]=move.color
  onMove(move)
  if(!replay){
    pixel(move.x,move.y,move.color)
    if(me.id!==move.player)showMove(move)
  }
  if(me.id===move.player&&!move.undo){
    me.count++;me.ready=move.ready
    updateButton()
  }
  if(cell && pos(cell)===pos(move)){lookup++;detail(move)}
  if(guide && match(move)!==undefined)progress()
}
async function connect(){
  source?.close()
  connected=false;status();updateButton()
  try{await api('join')}catch(error){
    if(!toastConnection)toast(error.message,5000)
    toastConnection=true
    setTimeout(connect,4000);return
  }
  source=new EventSource('/api/live?mode='+mode)
  listen(source)
  source.onerror=()=>{
    connected=false;status();updateButton()
    if(source.readyState===EventSource.CLOSED)setTimeout(connect,3500)
  }
  source.addEventListener('board',event=>{
    const state=JSON.parse(event.data),first=!board
    if(!first && (arena.season?.id!==state.season.id || state.width!==W)){
      if(replay)endReplay()
      clearGuide();select(null)
    }
    setSize(state.width,state.height)
    seq=state.seq;offset=state.time-Date.now();me=state.me;cooldown=state.cooldown
    board=Uint8Array.from(atob(state.pixels),c=>c.charCodeAt(0))
    connected=true;toastConnection=false
    communityReady(state);profile();updateButton()
    if(!replay)render(board)
    if(first)readLink()
    else if(cell){
      const chosen=color
      pickMode(false);select(cell);choose(chosen)
    }
    if(guide)progress()
  })
  source.addEventListener('online',event=>status(Number(event.data)))
  source.addEventListener('move',event=>receive(JSON.parse(event.data)))
  source.addEventListener('profile',event=>{
    const p=JSON.parse(event.data)
    if(p.id===me.id){Object.assign(me,p);profile()}
  })
}
function updateButton(){
  const remaining=Math.ceil(((me?.ready||0)-sessionTime())/1000)
  const waiting=remaining>0
  const el=$('#place')
  el.disabled=!connected||waiting||busy||arena.paused||arena.banned||!!waitForRaid()
  el.classList.toggle('waiting',waiting)
  const text=waiting?String(Math.floor(remaining/60)).padStart(2,'0')+':'+String(remaining%60).padStart(2,'0'):'Piksel koy'
  const label=arena.banned?'Askıda':arena.paused?'Duraklatıldı':waiting?text:waitForRaid()?'Hazırlan':world?(arena.clan?'Fethet':'Klan seç'):text
  if(el.textContent!==label)el.innerHTML=icon(waiting?'timer':world?'flag':'pen')+'<span>'+label+'</span>'
}
function pickMode(enabled){
  picking=enabled
  $('#picker').setAttribute('aria-pressed',String(picking))
  if(picking)toast('Rengini almak istediğin pikseli seç.')
}
function choose(c,sound=false){
  pickMode(false)
  color=c
  const buttons=$('#colors').children
  for(let i=0;i<buttons.length;i++){
    const current=i===c
    buttons[i].setAttribute('aria-pressed',String(current))
    buttons[i].innerHTML=current?icon('check'):''
  }
  $('#picker').style.color=c>=names.length?palette[c]:''
  $('#picker').style.background=c>=names.length?palette[c]+'33':''
  if(c>=names.length){
    $('#picker').style.boxShadow='inset 0 -6px 0 '+palette[c]
    $('#picker').title='Alınan renk '+palette[c]
  }else{
    $('#picker').style.boxShadow=''
    $('#picker').title='Tuvalden renk al (I)'
  }
  setSelection(cell,color)
  if(sound)beep()
}
names.forEach((name,c)=>{
  const button=document.createElement('button')
  button.title=name;button.setAttribute('aria-label',name)
  button.style.setProperty('--c',palette[c])
  if([15,16].includes(c))button.className='light'
  button.onclick=()=>choose(c,true)
  $('#colors').append(button)
})
function detail(move){
  $('#original').style.background=palette[board[pos(cell)]]
  const name=move?.undo?'Yönetici düzeltmesi':(move?.tag?'['+move.tag+'] ':'')+move?.name
  $('#cellInfo').textContent=cell.x+', '+cell.y+'  ·  '+(move?name+' · '+stamp(move.time):world?(arena.land[pos(cell)]?'Tarafsız kara':'Su · Kapalı'):'Başlangıç tuvali')
  $('#report').hidden=!move||!!move.undo||move.player===me.id
  $('#report').onclick=()=>report(move)
}
function match(c){
  if(!guide)return
  const x=c.x-guide.x,y=c.y-guide.y
  if(x<0||y<0||x>=guide.w||y>=guide.h)return
  const n=guide.cells[y*guide.w+x]
  if(n!==255)return n
}
function select(c){
  if(!board||replay)return false
  if(c&&picking){choose(board[pos(c)],true);toast('Renk alındı · '+palette[color]);return false}
  cell=c
  $('#details').hidden=!cell
  $('#report').hidden=true
  const id=++lookup
  if(cell){
    const target=match(cell)
    if(target!==undefined)choose(target)
    $('#original').style.background=palette[board[pos(cell)]]
    $('#cellInfo').textContent=cell.x+', '+cell.y
    api('cell?x='+cell.x+'&y='+cell.y).then(({move})=>{
      if(id===lookup)detail(move)
    }).catch(()=>{})
  }
  setSelection(c,color)
  return !!cell
}
async function place(){
  if(!connected||replay||busy||me.ready>sessionTime()||$('#place').disabled)return
  if(arena.verifiedOnly&&!arena.auth.verified)return $('#profile').click()
  if(world&&!arena.clan)return openClans()
  if(!cell){
    const c=center()
    select(c);focusCell(c)
    toast(world?'Bir kara karesi seçip Fethet ile onayla.':'Kareyi seç, ardından “Piksel koy” ile onayla.')
    return
  }
  if(world&&!arena.land[pos(cell)])return toast('Yalnızca karadaki kareleri alabilirsin.')
  if(!world&&board[pos(cell)]===color){toast('Bu kare zaten aynı renkte. Farklı bir renk seç.');return}
  const target=cell
  busy=true;updateButton()
  try{
    const move=await api('place',{...target,color})
    receive(move)
    beep(true)
    if(cell===target)select(null)
    toast((world?'Kare kazanıldı · ':'Piksel yerleştirildi · ')+move.x+', '+move.y,1550)
    afterPlace()
  }catch(e){toast(e.message)}
  finally{busy=false;updateButton()}
}
$('#picker').onclick=()=>pickMode(!picking)
$('#clear').onclick=()=>select(null)
$('#place').onclick=place
setInterval(updateButton,200)
setupView(select);choose(9)
function goTo(c){
  if(replay)endReplay()
  pickMode(false);select({x:c.x,y:c.y});focusCell(c,17)
}
function home(){endReplay();pickMode(false);select(null);fit()}
setupCommunity({api,choose,home,me:()=>me,cell:()=>cell,color:()=>color,center,guide:()=>guide,time:sessionTime,
  replay:()=>!!replay,refresh:connect,goto:goTo,update:updateButton})


$('#profile').onclick=()=>{
  if(!me)return toast('Önce sunucuya bağlanman gerekiyor.')
  modal('Oyuncu profili','<form><div class="row" id="faces"></div><label>Kullanıcı adı<input name="name" required maxlength="16" minlength="2" autocomplete="off"></label><p>İki modda toplam <strong>'+fmt(me.count)+' piksel</strong> yerleştirdin. Oturumun bu tarayıcının çereziyle korunuyor.</p><div class="error" role="alert"></div><button class="primary">Kaydet</button></form>')
  showAuth()
  const form=$('#content form')
  form.elements.name.value=me.name
  let selected=me.avatar
  avatarNames.forEach((name,i)=>{
    const el=document.createElement('button')
    el.type='button';el.className='avatar';el.title=name;el.setAttribute('aria-label',name)
    avatar(el,i)
    el.classList.toggle('selected',selected===i)
    el.onclick=()=>{
      $('#faces .selected')?.classList.remove('selected')
      el.classList.add('selected');selected=i
    }
    $('#faces').append(el)
  })
  form.onsubmit=async e=>{
    e.preventDefault()
    try{
      const p=await api('profile',{name:form.elements.name.value,avatar:selected})
      Object.assign(me,p);profile();dismiss();toast('Profil güncellendi.')
    }catch(error){form.querySelector('.error').textContent=error.message}
  }
}
$('#ranking').onclick=async()=>{
  if(!connected)return toast('Bağlantı kuruluyor.')
  modal('Sıralama','<p>Hamleler yükleniyor…</p>')
  const area=$('#content p')
  try{
    const data=await api('top')
    if(!area.isConnected)return
    $('#content').innerHTML='<div class="stats"><span><b>'+fmt(data.total)+'</b>Toplam hamle</span><span><b>'+(data.rank?'#'+fmt(data.rank):'—')+'</b>Senin sıran</span></div>'
    if(world){
      const standings=document.createElement('section')
      standings.className='worldRanks'
      standings.innerHTML='<b>Klanların kontrol ettiği kareler</b>'
      if(!data.clans.length)standings.innerHTML+='<p>Henüz kimse toprak kazanmadı.</p>'
      for(const c of data.clans){
        const line=document.createElement('div')
        line.className='entry'
        line.innerHTML='<i class="chip"></i><span></span><b>'+c.area+' kare</b>'
        line.children[0].style.background=palette[c.color]
        line.children[1].textContent='['+c.tag+'] '+c.name
        standings.append(line)
      }
      $('#content').append(standings)
    }
    if(!data.players.length){
      $('#content').insertAdjacentHTML('beforeend','<p>Henüz kimse piksel koymadı. İlk hamleyi yaparak sıralamayı başlatabilirsin.</p><button class="primary">Tuvale dön</button>')
      $('#content button').onclick=dismiss
      return
    }
    const list=document.createElement('div');list.className='list'
    data.players.forEach((p,i)=>{
      const row=document.createElement('div')
      row.className='entry'+(p.id===me.id?' mine':'')
      row.innerHTML='<small>'+(i+1)+'</small><span class="avatar"></span><span></span><b>'+fmt(p.count)+' px</b>'
      avatar(row.children[1],p.avatar)
      row.children[2].textContent=p.name+(p.id===me.id?' (sen)':'')
      list.append(row)
    })
    $('#content').append(list)
    $('#content').insertAdjacentHTML('beforeend','<p>En çok piksel yerleştiren ilk 50 oyuncu gösterilir. Üzeri boyanan pikseller de sayılır.</p>')
  }catch(e){area.textContent=e.message}
}

$('#coords').onclick=()=>{
  const c=cell||center()
  modal('Koordinata git','<form><div class="row"><label>X · 0–'+(W-1)+'<input type="number" name="x" min="0" max="'+(W-1)+'" value="'+c.x+'" required></label><label>Y · 0–'+(H-1)+'<input type="number" name="y" min="0" max="'+(H-1)+'" value="'+c.y+'" required></label></div><button class="primary">Konuma git</button></form>')
  $('#content form').onsubmit=e=>{
    e.preventDefault()
    const form=e.currentTarget.elements
    const next={x:+form.x.value,y:+form.y.value}
    pickMode(false);select(next);focusCell(next,18);dismiss()
  }
}
function buildLink(){
  const c=cell||center()
  const params=new URLSearchParams({x:c.x,y:c.y,c:color})
  if(guide){
    params.set('at',[guide.x,guide.y,guide.w,guide.h].join(','))
    params.set('art',btoa(String.fromCharCode(...guide.cells)))
  }
  return location.origin+'/?mode='+mode+'#'+params
}
function readLink(){
  if(!location.hash||!board)return
  const params=new URLSearchParams(location.hash.slice(1))
  const x=Number(params.get('x')),y=Number(params.get('y')),c=Number(params.get('c'))
  if(!params.has('x')||!params.has('y')||!inside(x,y))return toast('Konum bağlantısı geçersiz.')
  if(replay)endReplay()
  clearGuide()
  if(!world&&params.has('art')){
    try{
      const [a,b,w,h]=params.get('at').split(',').map(Number)
      if(!inside(a,b)||!inside(a+w-1,b+h-1)||w<1||h<1||w>32||h>32||params.get('art').length>1400)throw Error()
      const cells=Array.from(atob(params.get('art')),c=>c.charCodeAt(0))
      if(cells.length!==w*h||cells.some(n=>n!==255&&!palette[n]))throw Error()
      guide={x:a,y:b,w,h,cells};setPattern(guide);progress()
    }catch{toast('Bağlantıdaki şablon geçersiz.')}
  }
  if(!world&&palette[c])choose(c)
  select({x,y});focusCell({x,y},guide?12:18)
}
window.addEventListener('hashchange',readLink)
$('#share').onclick=()=>{
  if(replay)return exportPNG()
  const c=cell||center()
  modal('Tuvali paylaş','<p>Bağlantıyı açanlar <strong>'+c.x+', '+c.y+'</strong> konumuna gider. '+(guide?'Şablon ve ilerleme de görünür.':'Seçtiğin renk de bağlantıya eklenir.')+'</p><input readonly aria-label="Konum bağlantısı"><button class="primary">Bağlantıyı kopyala</button><button id="download">Tuvali PNG olarak indir</button>')
  const input=$('#content input')
  input.value=buildLink()
  if(['127.0.0.1','localhost'].includes(location.hostname)){
    $('#content').insertAdjacentHTML('beforeend','<p>Bu adres yalnızca bu bilgisayarda açılır. Aynı ağda birlikte oynamak için <strong>npm run lan</strong> ile ağ tuvalini başlatıp terminaldeki ağ adresini aç.</p>')
  }
  input.onclick=()=>input.select()
  $('#content button').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(input.value)
    }catch{
      input.select()
      if(!document.execCommand('copy')){$('#content p').textContent='Bağlantı seçildi. Kopyalamak için Ctrl+C kullan.';return}
    }
    dismiss();toast('Konum bağlantısı kopyalandı.')
  }
  $('#download').onclick=exportPNG
}
function exportPNG(){
  const a=document.createElement('a')
  a.href=$('#pixels').toDataURL('image/png')
  a.download='pixora-'+(replay?replay.base+replay.index:seq)+'.png'
  a.click()
}

function missing(){
  const result=[]
  guide.cells.forEach((c,i)=>{
    const x=guide.x+i%guide.w,y=guide.y+Math.floor(i/guide.w)
    if(c!==255 && board[x+y*W]!==c)result.push({x,y})
  })
  return result
}
function progress(){
  const all=guide.cells.filter(c=>c!==255).length
  const todo=missing().length
  guide.done=new Set()
  guide.cells.forEach((c,i)=>{
    if(board[guide.x+i%guide.w+(guide.y+Math.floor(i/guide.w))*W]===c)guide.done.add(i)
  })
  setPattern(guide)
  $('#progress').textContent=(all-todo)+' / '+all+' piksel'
  $('#guideTools').hidden=false
  $('#next').disabled=todo===0
  if(!todo)$('#progress').textContent='Şablon tamamlandı!'
}
function clearGuide(){
  guide=null;setPattern(null);$('#guideTools').hidden=true
}
function nextCell(){
  const todo=missing()
  if(!todo.length)return
  // Different players get different starting points without locking the canvas.
  const next=todo[(me.id-1)%todo.length]
  pickMode(false);select(next);focusCell(next,15)
}
function usePattern(pattern){
  const c=cell||center()
  const x=Math.max(0,Math.min(W-pattern.w,c.x-Math.floor(pattern.w/2)))
  const y=Math.max(0,Math.min(H-pattern.h,c.y-Math.floor(pattern.h/2)))
  guide={x,y,...pattern};setPattern(guide);progress()
  dismiss();focusCell(c,12);nextCell()
}
$('#next').onclick=nextCell
$('#hideGuide').onclick=()=>{clearGuide();select(null)}
$('#templates').onclick=()=>{
  if(!board)return toast('Önce tuvalin yüklenmesini bekle.')
  const c=cell||center()
  modal('Çizim şablonları','<p>Şablon <strong>'+c.x+', '+c.y+'</strong> çevresine yerleşir. İşaretli kareyi seçince doğru renk otomatik gelir. Her hamleyi sen onaylarsın.</p><div class="choices"></div><button id="loadImage">Kendi görselini seç</button><input type="file" accept="image/png,image/jpeg,image/webp" hidden><p>PNG, JPG veya WebP kullanabilirsin. Görsel en fazla 32 × 32 kareye uyarlanır. Şablonu arkadaşlarına göndermek için Paylaş’a dokun.</p><div class="error" role="alert"></div>')
  for(const [name,rows] of Object.entries(sprites)){
    const button=document.createElement('button'),pattern=stencil(rows)
    button.append(picture(pattern),name);button.onclick=()=>usePattern(pattern)
    $('.choices').append(button)
  }
  const input=$('#content input')
  $('#loadImage').onclick=()=>input.click()
  input.onchange=async()=>{
    const file=input.files[0]
    if(!file)return
    const error=$('#content .error')
    try{
      if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5000000)throw Error()
      const image=await createImageBitmap(file)
      const scale=Math.min(1,32/Math.max(image.width,image.height))
      const w=Math.max(1,Math.round(image.width*scale)),h=Math.max(1,Math.round(image.height*scale))
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h
      const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,w,h);image.close()
      const rgba=ctx.getImageData(0,0,w,h).data
      const colors=palette.map(c=>c.slice(1).match(/../g).map(n=>parseInt(n,16)))
      const cells=[]
      for(let i=0;i<rgba.length;i+=4){
        let best=255,distance=Infinity
        if(rgba[i+3]>100)colors.forEach(([r,g,b],j)=>{
          const d=(r-rgba[i])**2+(g-rgba[i+1])**2+(b-rgba[i+2])**2
          if(d<distance){distance=d;best=j}
        })
        cells.push(best)
      }
      if(cells.every(c=>c===255))throw Error()
      if(input.isConnected && $('dialog').open)usePattern({w,h,cells})
    }catch{error.textContent='Görsel okunamadı. 5 MB’tan küçük, tamamen saydam olmayan bir görsel seç.'}
  }
}

function seek(index){
  if(!replay)return
  const r=replay
  while(r.index>index){
    const m=r.moves[--r.index];pixel(m.x,m.y,m.previous)
  }
  while(r.index<index){
    const m=r.moves[r.index++];pixel(m.x,m.y,m.color)
  }
  $('#range').value=index
  const m=r.moves[index-1]
  $('#frame').textContent=(m?m.name+' · '+stamp(m.time):r.base?'Önceki durum':'Başlangıç')+'  ·  '+fmt(r.base+index)+' / '+fmt(r.base+r.moves.length)
  if(index===r.moves.length)pause()
}
function pause(){
  if(replay)clearInterval(replay.timer)
  if(replay)replay.timer=null
  $('#play').innerHTML=icon('play')
  $('#play').setAttribute('aria-label','Oynat')
}
function play(){
  if(!replay)return
  if(replay.timer)return pause()
  if(replay.index===replay.moves.length)seek(0)
  $('#play').innerHTML=icon('pause')
  $('#play').setAttribute('aria-label','Duraklat')
  replay.timer=setInterval(()=>seek(replay.index+1),Math.max(55,Math.min(800,15000/replay.moves.length)))
}
function endReplay(){
  if(!replay)return
  pause();replay=null;render(board);allowSelection(true)
  document.body.classList.remove('review')
  $('#timeline').hidden=true;$('#palette').hidden=false
  $('#replay').classList.remove('current')
  $('#templates').hidden=world;$('#share span').textContent='Paylaş'
  $('#share').title='Paylaş';$('#share').setAttribute('aria-label','Paylaş')
  $('#share').innerHTML=icon('share')+'<span>Paylaş</span>'
}
let openingHistory=false
$('#replay').onclick=async()=>{
  if(replay)return endReplay()
  if(!connected||openingHistory)return
  if(!seq){
    modal('Tuval geçmişi','<p>İlk piksel yerleştirildiğinde kayıt başlar. Burada son 1.000 hamleyi sırayla izleyebilir, istediğin anı görsel olarak indirebilirsin.</p><button class="primary">Tuvale dön</button>')
    $('#content button').onclick=dismiss;return
  }
  const last=seq,snapshot=board.slice()
  openingHistory=true
  try{
    const {moves}=await api('history?last='+last)
    select(null);clearGuide();pickMode(false);allowSelection(false)
    replay={moves,index:moves.length,base:last-moves.length}
    document.body.classList.add('review');render(snapshot)
    $('#replay').classList.add('current')
    if($('#heat').classList.contains('selected'))$('#heat').click()
    $('#timeline').hidden=false;$('#palette').hidden=true
    $('#templates').hidden=true;$('#share').title='PNG indir';$('#share').setAttribute('aria-label','PNG indir')
    $('#share').innerHTML=icon('download')+'<span>PNG indir</span>'
    $('#range').max=moves.length
    pause();seek(0)
    if(last>moves.length)toast('Son 1.000 hamleyi izliyorsun.')
  }catch(e){toast(e.message)}
  finally{openingHistory=false}
}
$('#range').oninput=e=>{pause();seek(+e.target.value)}
$('#play').onclick=play
$('#back').onclick=endReplay
$('#brand').onclick=home
$('#help').onclick=()=>{
  if(world){
    modal('Dünya Savaşı','<p><strong>Klanını seç.</strong> Bir klana katıl veya kendi amblemini, adını ve rengini belirle.</p><p><strong>Bir kara karesine dokun.</strong> Fethet ile kendi rengine boya. Müttefiklerinin alanları ve su korunur. Rakibin karesini alırsan puan sana geçer.</p><p><strong>Sezon 72 saat sürer.</strong> Bittiğinde en çok kara karesini elinde tutan klan kazanır. Kupa simgesinden sıralamayı, sayaçtan eski sezonları aç.</p><p>Yayıncı araçlarından baskın planla. Kalkanla bir bölgeyi takip et.</p><button class="primary">Klanlar</button>')
    $('#content button').onclick=openClans
    return
  }
  modal('Nasıl oynanır?',`
    <p><strong>Bir kare seç.</strong> Tuvalde bir kareye dokun, rengini seç ve Piksel koy’a bas. Başkasının karesini de boyayabilirsin. Her hamleden sonra ${cooldown/1000} saniye beklersin.</p>
    <p><strong>Yaklaş ve gezin.</strong> Fare tekerleğiyle veya iki parmağınla yakınlaş. Sürükleyerek hareket et. Sol üstten koordinata gidebilirsin.</p>
    <p><strong>Birlikte çiz.</strong> Bir konum seçip Şablonlar’ı aç. Paylaş ile ekibini aynı desene çağır. Sıradaki düğmesi eksik bir kareyi bulur.</p>
    <p><strong>Sezon ve klanlar.</strong> Her 72 saatte galeriye yeni bir tuval eklenir. Aynı anda 3, 10, 25, 50 ve 100 oyuncu olduğunda yeni alan açılır. Sol menüden baskınları ve savunmayı yönet.</p>
    <p><strong>Kısayollar</strong><br>Ok tuşlarıyla gez, Enter ile boya. I ile renk al. + / − ile yakınlaş, 0 ile ortala. Esc seçimi kaldırır.</p>
    <button class="primary">Anladım</button>`)
  $('#content button').onclick=dismiss
}
window.addEventListener('keydown',e=>{
  if($('dialog').open||e.ctrlKey||e.altKey||e.metaKey)return
  if(e.key==='Enter' && document.activeElement?.tagName==='BUTTON')return
  const arrows={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}
  if(e.key in arrows && !replay){
    e.preventDefault()
    const [dx,dy]=arrows[e.key],c=cell||center()
    const next={x:c.x+dx,y:c.y+dy}
    if(inside(next.x,next.y)){pickMode(false);select(next);focusCell(next);$('#stage').focus()}
    return
  }
  switch(e.key.toLowerCase()){
    case 'escape':if(replay)endReplay();else if(picking)pickMode(false);else if(cell)select(null);else clearGuide();break
    case '+':case '=':$('#in').click();break
    case '-':$('#out').click();break
    case '0':fit();break
    case 'f':$('#screen').click();break
    case 'i':if(!replay&&!world)$('#picker').click();break
    case 'enter':if(!e.repeat)place();break
  }
})
const authReturn=sessionStorage.getItem('oauthReturn')
const authResult=new URLSearchParams(location.search).get('auth')
if(authResult&&authReturn){
  sessionStorage.removeItem('oauthReturn')
  const target=new URL(authReturn,location.origin)
  if(target.origin===location.origin&&target.pathname==='/'){
    target.searchParams.set('auth',authResult)
    location.replace(target)
  }else connect()
}else connect()
