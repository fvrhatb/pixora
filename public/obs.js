import { palette,sprites,stencil } from './pixels.js'

const $ = id => document.getElementById(id)
const options = new URLSearchParams(location.search)
const world = options.get('mode') === 'world'
const clan = options.get('clan')
const query = new URLSearchParams({ mode: world ? 'world' : 'classic' })
if (clan && /^\d{1,12}$/.test(clan) && Number(clan) > 0) query.set('clan', clan)
$('mode').textContent = world ? 'Dünya Savaşı' : 'Klasik Tuval'
const format = n => Number(n || 0).toLocaleString('tr-TR')
let state
let offset = 0

function timeLeft(end, now) {
  let seconds = Math.max(0, Math.ceil((end - now) / 1000))
  const chunks = []
  if (seconds >= 3600) {
    chunks.push(Math.floor(seconds / 3600))
    seconds %= 3600
  }
  chunks.push(Math.floor(seconds / 60), seconds % 60)
  return chunks.map(v => String(v).padStart(2, '0')).join(':')
}

function paintTime() {
  if (!state) return
  const now = Date.now() + offset
  const { season, raid } = state
  if (season && Number.isFinite(season.ends)) {
    $('remaining').textContent = timeLeft(season.ends, now)
    $('season').textContent = 'Sezon ' + season.id + ' · Kalan'
  } else {
    $('remaining').textContent = '—'
    $('season').textContent = 'Kalan süre'
  }

  const active = raid && raid.ends > now
  $('raid').hidden = !active
  if (active) {
    const starts = raid.starts > now
    $('raid').classList.toggle('active', !starts)
    $('raidTitle').textContent = starts ? 'Klan baskını başlıyor' : 'Klan baskını sürüyor'
    $('raidTarget').textContent = 'Hedef · ' + raid.x + ', ' + raid.y
    $('raidTime').textContent = timeLeft(starts ? raid.starts : raid.ends, now)
  }
}

function colorOrFallback(color) {
  if (Number.isInteger(color)) return palette[color] || '#9a78ff'
  if (/^#[\da-f]{6}$/i.test(color || '')) return color
  return '#9a78ff'
}

function paint() {
  $('online').textContent = format(state.online)
  $('total').textContent = format(state.total)
  $('spotlight').hidden = !state.clan
  if (state.clan) {
    const team = state.clan
    $('spotlight').style.setProperty('--clan-color', colorOrFallback(team.color))
    const art=stencil(sprites[['Kedi','Mantar','Yıldız','Uzaylı','Kalp','Kiraz'][team.logo]||'Kedi'])
    const emblem=document.createElement('canvas')
    emblem.width=art.w;emblem.height=art.h
    emblem.style.cssText='width:75%;image-rendering:pixelated'
    const ctx=emblem.getContext('2d')
    art.cells.forEach((c,i)=>{
      if(c!==255){ctx.fillStyle=palette[c];ctx.fillRect(i%art.w,Math.floor(i/art.w),1,1)}
    })
    $('clanLogo').replaceChildren(emblem)
    $('clanName').textContent = [team.tag && '[' + team.tag + ']', team.name].filter(Boolean).join(' ')
    $('clanMembers').textContent = format(team.members) + ' üye'
    $('clanArea').textContent = format(team.area) + ' kare'
  }

  const rows = (state.leaders || []).slice(0, 3).map(team => {
    const item = document.createElement('li')
    const teamName = document.createElement('span')
    const area = document.createElement('b')
    teamName.textContent = [team.tag && '[' + team.tag + ']', team.name].filter(Boolean).join(' ')
    area.textContent = format(team.area)
    item.style.setProperty('--clan-color', colorOrFallback(team.color))
    item.append(teamName, area)
    return item
  })
  $('leaderboard').hidden = !rows.length
  $('leaders').replaceChildren(...rows)
  paintTime()
}

async function poll() {
  try {
    const sent = Date.now()
    const res = await fetch('/api/overlay?' + query, { cache: 'no-store', signal: AbortSignal.timeout(6000) })
    if (!res.ok) throw new Error('Yayın verisi alınamadı.')
    const data = await res.json()
    state = data
    if (Number.isFinite(data.time)) offset = data.time - (sent + Date.now()) / 2
    paint()
    $('status').classList.add('connected')
    $('status').textContent = 'Canlı'
  } catch {
    $('status').classList.remove('connected')
    $('status').textContent = 'Yeniden bağlanıyor'
  } finally {
    setTimeout(poll, 3000)
  }
}

setInterval(paintTime, 250)
poll()
