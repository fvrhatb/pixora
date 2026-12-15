import { $,icon,modal,toast,dismiss,avatar,avatarNames,beep } from './ui.js'
import { W,H,palette } from './pixels.js'
import { gallery } from './gallery.js'
import { admin } from './admin.js'

const params=new URLSearchParams(location.search)
export const mode=params.get('mode')==='world'?'world':'classic'
export const world=mode==='world'
export const arena={clan:null,raid:null,watch:null}
let api,controls,first=true,heat,active=false,assigned=false,pending=false,lastAlert=0,claimed
const here=()=>controls.cell()||controls.center()
const time=()=>controls.time()
const clock=ms=>{
  const seconds=Math.max(0,Math.ceil(ms/1000))
  return [Math.floor(seconds/3600),Math.floor(seconds/60)%60,seconds%60].map(v=>String(v).padStart(2,'0')).join(':')
}
const label=()=>world?'Dünya Savaşı':'Klasik Tuval'
const button=(title,click,cls='')=>{
  const b=document.createElement('button')
  b.className=cls;b.type='button';b.textContent=title
  b.onclick=async()=>{
    b.disabled=true
    try{await click()}catch(e){fail(e)}finally{b.disabled=false}
  }
  return b
}
function fail(e){
  if(!$('dialog').open)return toast(e.message)
  let msg=$('#content .error')
  if(!msg){msg=document.createElement('div');msg.className='error';$('#content').prepend(msg)}
  msg.textContent=e.message
  msg.scrollIntoView({block:'nearest'})
}
function box(title,description,cls=''){
  const el=document.createElement('div')
  el.className='teamRow '+cls
  const text=document.createElement('div')
  const name=document.createElement('b'),line=document.createElement('small')
  name.textContent=title;line.textContent=description
  text.append(name,line);el.append(text)
  return el
}
function badge(clan){
  const el=document.createElement('span')
  el.className='avatar';avatar(el,clan.logo);el.style.boxShadow='0 0 0 3px '+palette[clan.color]
  return el
}
function linkBox(title,url){
  const label=document.createElement('label')
  label.textContent=title
  const input=document.createElement('input')
  input.readOnly=true;input.value=url;input.onclick=()=>input.select()
  label.append(input,button('Bağlantıyı kopyala',async()=>{
    try{await navigator.clipboard.writeText(url)}
    catch{input.select();if(!document.execCommand('copy'))return}
    label.querySelector('button').textContent='Kopyalandı ✓'
  }))
  return label
}
export function showAuth(){
  const container=document.createElement('section')
  container.className='accounts'
  for(const provider of arena.auth.providers){
    const name=provider.id==='kick'?'Kick':'Twitch'
    const title=provider.linked?name+' · '+provider.displayName:name+' ile giriş'
    const login=button(title,()=>{
      sessionStorage.setItem('oauthReturn',location.pathname+location.search+location.hash)
      location.href='/auth/'+provider.id+'/start'
    },provider.id)
    login.disabled=!provider.enabled || provider.linked
    if(!provider.enabled){login.title='Sunucuda '+name+' uygulama anahtarları tanımlı değil';login.append(' · Kapalı')}
    container.append(login)
  }
  $('#content').append(container)
  if(arena.auth.verified)$('#content').append(button('Oturumu kapat',async()=>{
    await api('logout',{})
    location.replace('/?mode='+mode)
  }))
  if(arena.auth.providers.some(p=>!p.enabled)){
    const note=document.createElement('p')
    note.className='miniNote'
    note.textContent='Kapalı giriş seçenekleri için sunucuda sağlayıcı anahtarları gerekli.'
    $('#content').append(note)
  }
  $('#content').append(button('Yönetici paneli',()=>admin(mode)))
}
function switchTo(next){
  if(mode===next){controls.home();return}
  location.href='/?mode='+next
}
export function setupCommunity(actions){
  controls=actions;api=actions.api
  document.body.classList.toggle('world',world)
  document.title=label()+' · Pixora'
  $(world?'#world':'#home').classList.add('current')
  $('#templates').hidden=world
  $('#territory').hidden=!world
  $('#territory').onclick=openClans
  $('#clans').onclick=openClans
  $('#season').onclick=()=>gallery(api,mode)
  $('#home').onclick=()=>switchTo('classic')
  $('#world').onclick=()=>switchTo('world')
  $('#heat').onclick=toggleHeat
  $('#studio').onclick=studio
  $('#raidBar').onclick=()=>{assigned=true;requestTask()}
  $('#defend').onclick=defend
  $('#more').onclick=()=>{
    modal('Oyun menüsü','<div class="actions"></div>')
    for(const [id,title] of [['ranking','Sıralama'],['replay','Geçmiş'],['heat',active?'Isı haritasını kapat':'Isı haritası'],['defend','Bölge savunması'],['studio','Yayıncı araçları'],['season','Sezon galerisi'],['help','Nasıl oynanır?']]){
      const b=button(title,()=>{dismiss();$('#'+id).click()})
      b.insertAdjacentHTML('afterbegin',icon($('#'+id).dataset.icon))
      $('.actions').append(b)
    }
  }
  setInterval(tick,500)
}
function tick(){
  if(!arena.season)return
  $('#countdown').textContent=clock(arena.season.ends-time())
  const r=arena.raid
  $('#raidBar').hidden=!r||r.ends<=time()||controls.replay()
  if(!$('#raidBar').hidden){
    const waiting=time()<r.starts
    $('#raidBar span').textContent=(waiting?'Baskın · ':'Görev al · ')+clock((waiting?r.starts:r.ends)-time()).slice(3)
  }
}
function sync(s){
  const old=arena.raid
  Object.assign(arena,s)
  if(old?.starts!==arena.raid?.starts){
    assigned=false
    if(arena.raid&&!first){toast('Klanın yeni bir baskın başlattı. Görev almak için sayaca dokun.');beep(true)}
  }
  $('#defend').classList.toggle('selected',!!arena.watch)
  $('#studio').classList.toggle('selected',!!arena.raid&&arena.raid.ends>time())
  $('#clans').title=arena.clan?.name||'Klanlar'
  if(world){
    const clan=arena.clan
    if(clan)controls.choose(clan.color)
    $('#area').textContent=clan?arena.area+' kare':''
    $('#area').hidden=!clan
    const logo=$('#territory .avatar')
    logo.style.boxShadow=''
    if(clan)logo.replaceWith(badge(clan))
    else logo.innerHTML=icon('globe')
    $('#territoryLabel').textContent=clan?'['+clan.tag+'] '+clan.name:'Klanınla toprak kazan'
  }
  controls.update()
  tick()
}
export function connected(state){
  heat=Uint8Array.from(atob(state.heat),v=>v.charCodeAt(0))
  arena.land=state.land?Uint8Array.from(atob(state.land),v=>v.charCodeAt(0)):null
  if(world){
    claimed=Uint8Array.from(atob(state.claimed),v=>v.charCodeAt(0))
    const layer=$('#territories')
    layer.hidden=false;layer.width=W*6;layer.height=H*6
    for(let i=0;i<claimed.length;i++)if(claimed[i])outline(i)
  }
  Object.assign(arena,{season:state.season,auth:state.auth,verifiedOnly:state.verifiedOnly,banned:state.banned})
  $('#seasonNum').textContent='Sezon '+state.season.id
  sync({clan:state.clan,area:state.area,watch:state.watch,raid:state.raid,paused:state.paused})
  if(active)paintHeat()
  if(first){
    first=false
    if(params.has('invite'))invitation()
    if(params.has('auth')){
      toast(({ok:'Hesabın bağlandı.',cancel:'Giriş iptal edildi.',error:'Giriş tamamlanamadı.'})[params.get('auth')]||'Giriş tamamlanamadı.')
      params.delete('auth')
      history.replaceState(null,'','/?mode='+mode+location.hash)
    }
  }
}
export function listen(source){
  source.addEventListener('refresh',e=>{
    toast(JSON.parse(e.data).message)
    controls.refresh()
  })
  source.addEventListener('restriction',e=>{
    const {player,banned}=JSON.parse(e.data)
    if(player===controls.me()?.id){
      arena.banned=banned;controls.update()
      toast(banned?'Hesap askıya alındı.':'Hesap tekrar etkin.')
    }
  })
  let timer
  source.addEventListener('social',e=>{
    const {clan}=JSON.parse(e.data)
    if(clan&&clan!==arena.clan?.id)return
    clearTimeout(timer)
    timer=setTimeout(()=>api('social').then(sync).catch(fail),180)
  })
}
function paintHeat(){
  const canvas=$('#intensity')
  canvas.width=W;canvas.height=H
  const ctx=canvas.getContext('2d')
  const data=ctx.createImageData(W,H)
  for(let i=0;i<heat.length;i++){
    const count=heat[i]
    data.data.set(count?[255,Math.max(25,240-45*(count-1)),20,248]:[16,14,53,164],i*4)
  }
  ctx.putImageData(data,0,0)
}
function toggleHeat(){
  if(!heat)return
  active=!active
  $('#intensity').hidden=!active
  $('#heat').classList.toggle('selected',active)
  if(active){
    paintHeat()
    toast(heat.some(n=>n)?'Sarı ilk hamleyi, kırmızı sık değişen kareleri gösterir.':'Henüz hamle yok. İlk değişen kareler sarı görünecek.')
  }
}
function outline(i){
  if(i<0||i>=claimed.length)return
  const ctx=$('#territories').getContext('2d')
  const x=(i%W)*6,y=Math.floor(i/W)*6,c=claimed[i]
  ctx.clearRect(x,y,6,6)
  if(!c)return
  ctx.fillStyle='#171234'
  if(!x||claimed[i-1]!==c)ctx.fillRect(x,y,1,6)
  if(x===W*6-6||claimed[i+1]!==c)ctx.fillRect(x+5,y,1,6)
  if(claimed[i-W]!==c)ctx.fillRect(x,y,6,1)
  if(claimed[i+W]!==c)ctx.fillRect(x,y+5,6,1)
}
let heatFrame
export function onMove(m){
  const i=m.x+W*m.y
  heat[i]=Math.min(255,heat[i]+1)
  if(world){
    claimed[i]=m.clan?m.color+1:0
    for(const k of [i,i-1,i+1,i-W,i+W])outline(k)
    if(arena.clan){
      arena.area+=Number(m.clan===arena.clan.id)-Number(m.prevClan===arena.clan.id)
      $('#area').textContent=arena.area+' kare'
    }
  }
  if(active&&!heatFrame)heatFrame=requestAnimationFrame(()=>{heatFrame=0;paintHeat()})
  if(m.player===controls.me().id)return
  const w=arena.watch,clan=arena.clan?.id
  if(clan && clan===m.clan)return
  if((m.previousPlayer===controls.me().id || (clan&&m.prevClan===clan) ||
    (w && Math.abs(m.x-w.x)<=5 && Math.abs(m.y-w.y)<=5)) && time()-lastAlert>3500){
    lastAlert=time()
    const message='Bölgen değişti · '+m.x+', '+m.y
    toast(message,3500)
    $('#defend').classList.add('alert')
    arena.last={x:m.x,y:m.y}
    if(document.hidden&&localStorage.getItem('notify')==='on'&&window.Notification?.permission==='granted'){
      try{
        const n=new Notification('Pixora',{body:message,tag:'park-'+mode})
        n.onclick=()=>{window.focus();controls.goto(arena.last);n.close()}
      }catch{}
    }
  }
}
function defend(){
  if(!controls.me())return
  $('#defend').classList.remove('alert')
  const c=here(),watch=arena.watch
  modal('Bölge savunması','<p>Senin veya klanının boyadığı bir kareyi başka bir oyuncu değiştirirse haber verilir. Ayrıca seçtiğin karenin çevresindeki 11 × 11 alanı takip edebilirsin.</p>')
  if(arena.last)$('#content').append(button('Son değişikliğe git · '+arena.last.x+', '+arena.last.y,()=>{dismiss();controls.goto(arena.last)}))
  if(watch){
    $('#content').append(button('İzlenen bölgeye git · '+watch.x+', '+watch.y,()=>{dismiss();controls.goto(watch)}))
    $('#content').append(button('Bölge takibini durdur',async()=>{sync(await api('watch',{clear:true}));dismiss();toast('Bölge takibi kapatıldı.')}))
  }
  $('#content').append(button(c.x+', '+c.y+' çevresini izle',async()=>{sync(await api('watch',c));dismiss();toast('Bu bölge artık takipte.')} ,'primary'))
  if(window.Notification){
    const enabled=localStorage.getItem('notify')==='on'&&Notification.permission==='granted'
    $('#content').append(button(enabled?'Tarayıcı bildirimlerini kapat':'Sekme arka plandayken de bildir',async()=>{
      if(!enabled&&await Notification.requestPermission()!=='granted')throw Error('Bildirim izni verilmedi.')
      localStorage.setItem('notify',enabled?'off':'on');defend()
    }))
  }
}
export function report(move){
  modal('Hamleyi bildir','<p>Seçtiğin hamleyi incelemesi için yöneticilere gönder.</p>')
  for(const reason of ['Uygunsuz çizim','Saldırgan ad','Bot şüphesi']){
    $('#content').append(button(reason,async()=>{await api('report',{reason,seq:move.seq});dismiss();toast('Bildirim yöneticiye iletildi.')}))
  }
}
async function requestTask(){
  if(!arena.raid||pending||controls.replay())return
  pending=true
  try{
    const {task,remaining}=await api('task',{})
    if(!task){assigned=false;toast(remaining?'Uygun kareler şu anda diğer oyuncularda.':'Hedef tamamlandı!');return}
    controls.goto(task)
    controls.choose(task.color)
    toast('Görevin · '+task.x+', '+task.y+'  ·  '+remaining+' kare kaldı')
  }catch(e){assigned=false;fail(e)}
  finally{pending=false}
}
export function afterPlace(){
  if(assigned && arena.raid?.ends>time())setTimeout(requestTask,450)
}
export function waitForRaid(){
  return assigned&&arena.raid&&arena.raid.starts>time()
}
function studio(){
  if(!controls.me())return
  const c=here(),clan=arena.clan,r=arena.raid
  modal('Yayıncı araçları','<div class="actions"></div>')
  const el=$('.actions')
  if(!clan)el.append(button('Baskın için klan kur veya katıl',openClans,'primary'))
  else{
    if(r&&r.ends>time()){
      el.append(box('Aktif baskın · '+r.x+', '+r.y,'Kalan süre '+clock(r.ends-time())))
      el.append(button('Bana görev ver',()=>{dismiss();assigned=true;requestTask()},'primary'))
    }
    if(clan.leader===controls.me().id){
      if(r&&r.ends>time())el.append(button('Baskını durdur',async()=>{sync(await api('raid',{cancel:true}));studio()}))
      else{
        const guide=controls.guide()
        el.append(box(guide?'Hedef · Aktif çizim şablonu':'Hedef · '+c.x+', '+c.y,
          'Klanına 5 dakika boyunca '+(guide?'eksik şablon kareleri':'bu alanın 11 × 11 karesi')+' dağıtılır. Her oyuncu kendi hamlesini onaylar.'))
        el.insertAdjacentHTML('beforeend','<label>Geri sayım<select id="delay"><option value="5">5 saniye</option><option value="15" selected>15 saniye</option><option value="30">30 saniye</option><option value="60">1 dakika</option></select></label>')
        el.append(button('Baskın başlat',async()=>{
          const pattern=guide&&{x:guide.x,y:guide.y,w:guide.w,h:guide.h,cells:guide.cells}
          sync(await api('raid',{...c,pattern,color:controls.color(),delay:Number($('#delay').value)}))
          dismiss();assigned=true;requestTask()
        },'primary'))
      }
    }else el.append(box('Klan baskınları','Klan liderin hedef belirlediğinde sayaç hepinizde görünür.'))
    el.append(linkBox('Klan daveti',inviteLink(clan)))
  }
  el.append(linkBox('OBS tarayıcı kaynağı · Şeffaf',location.origin+'/obs.html?mode='+mode+(clan?'&clan='+clan.id:'')))
}
const inviteLink=clan=>location.origin+'/?mode='+mode+'&invite='+clan.code
async function invitation(){
  try{
    const clan=await api('invite?code='+encodeURIComponent(params.get('invite')))
    modal('Klan daveti','')
    const row=box(clan.name,'['+clan.tag+'] · '+label())
    row.prepend(badge(clan))
    $('#content').append(row)
    if(!arena.clan)$('#content').append(button('Klana katıl',()=>change('join',{id:clan.id}),'primary'))
    else $('#content').append(button('Klanlarımı görüntüle',openClans))
    history.replaceState(null,'','/?mode='+mode)
  }catch(e){fail(e)}
}
async function change(action,data={}){
  sync(await api('clans',{action,...data}))
  if(['create','join','leave'].includes(action)){
    dismiss();toast(arena.clan?arena.clan.name+' klanındasın.':'Klandan ayrıldın.')
  }else await openClans()
}
function createClan(colors){
  if(!colors.length)throw Error('Şu anda tüm klan renkleri kullanılıyor.')
  modal('Klan kur','<form><div class="row"><label>Klan adı<input name="name" placeholder="Örn. Çizgi Takımı" minlength="2" maxlength="20" required></label><label>Etiket<input name="tag" placeholder="Örn. CT" minlength="2" maxlength="5" pattern="[a-zA-Z0-9]{2,5}" required></label></div><label>Amblem</label><div id="logos" class="row"></div><label>Klan rengi</label><div id="swatches"></div><div class="error"></div><button class="primary">Klanı oluştur</button></form>')
  let logo=0,color=colors[0]
  avatarNames.forEach((name,i)=>{
    const b=button('',()=>{logo=i;$('#logos .selected').classList.remove('selected');b.classList.add('selected')},'avatar'+(i?'':' selected'))
    b.title=name;b.setAttribute('aria-label',name);avatar(b,i);$('#logos').append(b)
  })
  colors.forEach((c,i)=>{
    const b=button('',()=>{color=c;$('#swatches .selected').classList.remove('selected');b.classList.add('selected')},i?'':'selected')
    b.title=palette[c];b.setAttribute('aria-label',palette[c]);b.style.background=palette[c]
    $('#swatches').append(b)
  })
  $('#content form').onsubmit=e=>{
    e.preventDefault()
    const form=e.currentTarget.elements
    change('create',{name:form.name.value,tag:form.tag.value,logo,color}).catch(fail)
  }
}
export async function openClans(){
  if(!controls.me())return
  modal('Klanlar','<p>Klanlar yükleniyor…</p>')
  const placeholder=$('#content p')
  try{
    const {list,own,colors,members}=await api('clans')
    if(!placeholder.isConnected)return
    placeholder.remove()
    const root=$('#content'),leader=own?.leader===controls.me().id
    if(own){
      const current=list.find(c=>c.id===own.id)
      const row=box(own.name,current.members+' üye · '+current.area+' kare · '+(leader?'Lidersin':'Üyesin'))
      row.prepend(badge(own))
      row.append(button('Üyeler',()=>{
        modal('Klan üyeleri','')
        for(const u of members){
          const line=box(u.name,u.id===own.leader?'Lider':'Üye')
          if(leader&&u.id!==own.leader){
            for(const [a,s] of [['transfer','Lider yap'],['kick','Çıkar']])line.append(button(s,()=>{if(confirm(u.name+' · '+s+'?'))return change(a,{player:u.id})}))
          }
          $('#content').append(line)
        }
        $('#content').append(button('Klanlara dön',openClans))
      }))
      root.append(row,linkBox('Davet bağlantın',inviteLink(own)))
    }else{
      root.append(button('Klan kur',()=>createClan(colors),'primary'))
      root.insertAdjacentHTML('beforeend','<p>Bir klan kur veya aşağıdan katıl. Dünya Savaşı’nda en fazla kara karesini elinde tutan klan sezonu kazanır.</p>')
    }
    for(const c of list){
      if(c.id===own?.id)continue
      const state=c.deal?.accepted?' · Müttefik':c.deal?' · Teklif bekliyor':''
      const row=box('['+c.tag+'] '+c.name,c.members+' üye · '+c.area+' kare'+state)
      row.prepend(badge(c))
      if(!own)row.append(button('Katıl',()=>change('join',{id:c.id})))
      else if(leader&&c.members){
        if(!c.deal)row.append(button('İttifak teklif et',()=>change('offer',{id:c.id})))
        else{
          const incoming=!c.deal.accepted&&c.deal.sender!==own.id
          if(incoming)row.append(button('Kabul',()=>change('accept',{id:c.id})))
          row.append(button(incoming?'Reddet':c.deal.accepted?'Bitir':'İptal',()=>change('cancel',{id:c.id})))
        }
      }
      root.append(row)
    }
    if(own){
      root.append(button('Yayıncı araçları',studio))
      root.append(button('Klandan ayrıl',()=>{if(confirm('Klandan ayrılmak istediğine emin misin?'))return change('leave')}))
    }
  }catch(e){fail(e)}
}
