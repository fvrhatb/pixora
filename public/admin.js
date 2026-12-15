import { modal, dismiss } from './ui.js'

const modes={classic:'Klasik Tuval',world:'Dünya Savaşı'}
const actions={pause:'Donduruldu',resume:'Devam ettirildi',end:'Sezon tamamlandı',ban:'Oyuncu yasaklandı',unban:'Yasak kaldırıldı',resolve:'Şikâyet çözüldü',undo:'Hamle geri alındı'}
const sections={reports:'Şikâyetler',recent:'Son hamleler',bans:'Yasaklar',audit:'İşlem kaydı'}
const empty={reports:'Açık şikâyet yok.',recent:'Bu sezon henüz hamle yok.',bans:'Yasaklı oyuncu yok.',audit:'Henüz yönetici işlemi yok.'}
const date=value=>new Intl.DateTimeFormat('tr-TR',{dateStyle:'medium',timeStyle:'short'}).format(new Date(value))
function element(tag,text,className){
  const node=document.createElement(tag)
  if(text!==undefined)node.textContent=text
  if(className)node.className=className
  return node
}
function button(label,run,className){
  const btn=element('button',label,className)
  btn.type='button'
  btn.onclick=run
  return btn
}

export async function admin(initialMode){
  modal('Yönetim','<div class="park-admin"></div>')
  const root=document.querySelector('.park-admin'),dialog=root.closest('dialog')
  let key='',mode=Object.hasOwn(modes,initialMode)?initialMode:'classic',section='reports',model=null,busy=false
  const controller=new AbortController()
  dialog.addEventListener('close',()=>{
    controller.abort()
    key='';model=null;root.replaceChildren()
  },{once:true})
  const current=()=>dialog.open && root.isConnected && !controller.signal.aborted
  const status=element('p',undefined,'park-admin-message')
  status.setAttribute('role','status')
  async function call(method='GET',body,actionMode=mode){
    const options={method,signal:controller.signal,redirect:'error',cache:'no-store',headers:{'X-Park-Key':key}}
    if(body){
      options.headers['Content-Type']='application/json'
      options.body=JSON.stringify(body)
    }
    const response=await fetch('/api/admin?mode='+actionMode,options)
    let data
    try{data=await response.json()}catch{throw Error('Sunucu yanıtı okunamadı.')}
    if(!response.ok || data.error)throw Error(data.error||'İşlem tamamlanamadı.')
    return data
  }
  function login(){
    const form=element('form')
    const label=element('label','Yönetici anahtarı')
    const input=element('input')
    input.type='password';input.required=true;input.maxLength=512;input.autocomplete='off';input.spellcheck=false
    label.append(input)
    const submit=element('button','Paneli aç','primary')
    submit.type='submit'
    form.append(label,submit)
    form.onsubmit=async e=>{
      e.preventDefault()
      if(busy)return
      key=input.value.trim()
      input.value=''
      if(!key)return
      busy=true;submit.disabled=true
      try{
        const result=await call()
        if(current()){model=result;status.textContent='';render()}
      }catch(e){
        key=''
        if(current()){status.textContent=e.message;input.focus()}
      }finally{busy=false;submit.disabled=false}
    }
    root.replaceChildren(form,status)
    input.focus()
  }
  async function update(body=null,actionMode=mode){
    if(busy)return
    busy=true
    root.setAttribute('aria-busy','true')
    const controls=[...root.querySelectorAll('button,input')].filter(b=>!b.disabled)
    controls.forEach(b=>b.disabled=true)
    let completed=false
    try{
      if(body){
        const result=await call('POST',body,actionMode)
        if(!result.ok)throw Error('İşlem onaylanmadı.')
        completed=true
      }
      const result=await call()
      if(!current())return
      model=result
      status.textContent=completed?actions[body.action]+'.':''
      render()
    }catch(e){
      if(!current())return
      status.textContent=(completed?actions[body.action]+'. Güncelleme alınamadı. ':'')+e.message
      // A stale list can be refreshed without repeating a submitted action.
      if(completed)render()
    }finally{
      busy=false;root.removeAttribute('aria-busy')
      controls.forEach(b=>b.disabled=false)
    }
  }
  function confirmAction(text,body,actionMode=mode){
    if(busy)return
    const box=element('section',undefined,'park-admin-confirm')
    const heading=element('h3',text)
    const buttons=element('div',undefined,'park-admin-controls')
    status.textContent=''
    buttons.append(button('Vazgeç',render),button('Onayla',()=>update(body,actionMode),'park-admin-danger'))
    box.append(heading,buttons)
    root.replaceChildren(box,status)
    buttons.firstChild.focus()
  }
  function endSeason(){
    const season=model.season.id
    const box=element('form',undefined,'park-admin-confirm')
    box.append(element('h3','Her iki modda da sezonu bitir'),
      element('p','Klasik Tuval ve Dünya Savaşı arşivlenir. İki mod için de yeni sezon başlar.'))
    const phrase='BİTİR '+season
    const label=element('label','Onaylamak için '+phrase+' yaz')
    const input=element('input');input.autocomplete='off';input.spellcheck=false;label.append(input)
    const controls=element('div',undefined,'park-admin-controls')
    const submit=element('button','İki modu da sonlandır','park-admin-danger')
    submit.type='submit';submit.disabled=true
    input.oninput=()=>{submit.disabled=input.value.trim()!==phrase}
    box.onsubmit=e=>{
      e.preventDefault()
      if(input.value.trim()===phrase)update({action:'end',season})
    }
    controls.append(button('Vazgeç',render),submit)
    box.append(label,controls)
    status.textContent='';root.replaceChildren(box,status);input.focus()
  }
  function item(entry){
    const card=element('li',undefined,'park-admin-item')
    const tools=element('div',undefined,'park-admin-controls')
    const player=entry.reportedName||entry.name||('Oyuncu #'+entry.player)
    const entryMode=entry.mode||mode
    const undo=()=>{
      const target={action:'undo',seq:entry.seq,x:entry.x,y:entry.y,season:entry.season??model.season.id}
      confirmAction(modes[entryMode]+' · ('+entry.x+', '+entry.y+') konumunda #'+entry.seq+' hamlesi geri alınsın mı?',target,entryMode)
    }
    if(section==='reports'){
      card.append(element('strong',entry.reason||'Bildirim'),element('p',(modes[entryMode]||modes[mode])+' · ('+entry.x+', '+entry.y+') · Bildirim #'+entry.id))
      card.append(element('p','Bildirilen oyuncu · '+player+' (#'+entry.player+')'))
      if(entry.player&&!model.bans.some(b=>b.player===entry.player)){
        tools.append(button('Oyuncuyu yasakla',()=>confirmAction(player+' yasaklansın mı?',{action:'ban',player:entry.player}),'park-admin-danger'))
      }
      if(entry.seq>0 && (entry.season==null||entry.season===model.season.id))tools.append(button('Hamleyi geri al',undo))
      tools.append(button('Çözüldü olarak işaretle',()=>update({action:'resolve',id:entry.id},entryMode)))
    }else if(section==='recent'){
      card.append(element('strong',player),element('p','#'+entry.seq+' · ('+entry.x+', '+entry.y+')'+(entry.undo?' · Geri alma':'')))
      if(!entry.undo)tools.append(button('Hamleyi geri al',undo))
      if(entry.player && !entry.undo && !model.bans.some(b=>b.player===entry.player)){
        tools.append(button('Oyuncuyu yasakla',()=>confirmAction(player+' yasaklansın mı?',{action:'ban',player:entry.player}),'park-admin-danger'))
      }
    }else if(section==='bans'){
      card.append(element('strong',player),element('p','Oyuncu #'+entry.player))
      tools.append(button('Yasağı kaldır',()=>confirmAction(player+' için yasak kaldırılsın mı?',{action:'unban',player:entry.player})))
    }else{
      card.append(element('strong',actions[entry.action]||entry.action),
        element('p',[entry.subject,date(entry.time)].filter(v=>v!=null&&v!=='').join(' · ')))
    }
    if(tools.childElementCount)card.append(tools)
    return card
  }
  function render(){
    if(!current())return
    const nav=element('div',undefined,'park-admin-modes')
    nav.setAttribute('aria-label','Yönetilen oyun modu')
    for(const [id,label] of Object.entries(modes)){
      const btn=button(label,async()=>{
        const previous=mode
        mode=id
        const before=model
        await update()
        if(model===before)mode=previous
      })
      btn.setAttribute('aria-pressed',String(id===mode));nav.append(btn)
    }
    const season=element('section',undefined,'park-admin-season')
    season.append(element('strong','Sezon '+model.season.id+' · '+(model.paused?'Donduruldu':'Oynanıyor')),
      element('p','Planlanan bitiş '+date(model.season.ends)))
    const controls=element('div',undefined,'park-admin-controls')
    const freeze=model.paused?'resume':'pause'
    controls.append(button(model.paused?'Oyunu sürdür':'Oyunu dondur',()=>confirmAction(
      'İki oyun modu da'+(model.paused?' yeniden başlatılsın mı?':' dondurulsun mu?'),{action:freeze})),
      button('Sezonu bitir',endSeason,'park-admin-danger'))
    season.append(controls)
    const tabs=element('div',undefined,'park-admin-tabs')
    for(const [id,label] of Object.entries(sections)){
      const tab=button(label+(id==='reports'?' ('+model.reports.length+')':''),()=>{
        section=id;status.textContent='';render()
      })
      tab.setAttribute('aria-pressed',String(id===section));tabs.append(tab)
    }
    const list=element('ul',undefined,'park-admin-list')
    for(const entry of model[section])list.append(item(entry))
    if(!list.childElementCount)list.append(element('li',empty[section],'park-admin-empty'))
    const footer=element('div',undefined,'park-admin-footer')
    footer.append(button('Yenile',()=>update()),button('Yönetimden çık',()=>{key='';dismiss()}))
    root.replaceChildren(nav,season,tabs,list,status,footer)
  }
  login()
}
