import { palette } from './pixels.js'
import { modal, icon } from './ui.js'

const date = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })
const number = n => Number(n || 0).toLocaleString('tr-TR')
const integers = c => Number.isInteger(c)
const rgba = palette.map(color => {
  const value = Number.parseInt(color.slice(1), 16)
  return [value >> 16, value >> 8 & 255, value & 255, 255]
})

function make(tag, className, label) {
  const el = document.createElement(tag)
  if (className) el.className = className
  if (label) el.textContent = label
  return el
}
function button(label, action, selected = false) {
  const el = make('button', 'gallery-action' + (selected ? ' gallery-selected' : ''), label)
  el.type = 'button'
  el.onclick = action
  return el
}
function download(url, filename, label) {
  const el = make('a', 'gallery-action')
  el.href = url
  el.download = filename
  el.innerHTML = icon('download')
  el.append(make('span', '', label))
  return el
}
function notices(root, text) {
  root.replaceChildren(make('p', 'gallery-message', text))
}
function scoreTable(title, entries, world) {
  const section = make('section', 'gallery-ranks')
  section.append(make('h3', '', title))
  if (entries.length === 0) {
    section.append(make('p', '', 'Bu sezonda puan kaydedilmedi.'))
    return section
  }
  const list = make('ol')
  entries.slice(0, 10).forEach((entry, i) => {
    const row = make('li')
    const name = make('span', 'gallery-player', [world && entry.tag && '[' + entry.tag + ']', entry.name].filter(Boolean).join(' '))
    const color = integers(entry.color) ? palette[entry.color] : entry.color
    if (world && /^#[0-9a-f]{6}$/i.test(color || '')) {
      const swatch = make('i', 'gallery-swatch')
      swatch.style.background = color
      swatch.setAttribute('aria-hidden', 'true')
      name.prepend(swatch)
    }
    row.append(make('span', 'gallery-rank', i === 0 ? '★' : String(i + 1)), name,
      make('strong', '', number(world ? entry.area : entry.count) + (world ? ' kare' : ' hamle')))
    list.append(row)
  })
  section.append(list)
  return section
}
function drawArchive({ width, height, pixels }) {
  if (!integers(width) || !integers(height) || width < 1 || height < 1 || width > 1200 || height > 600) {
    throw Error('Tuval boyutları geçersiz.')
  }
  const values = atob(pixels)
  if (values.length !== width * height) throw Error('Tuval verisi eksik.')
  const canvas = make('canvas', 'gallery-canvas')
  canvas.width = width
  canvas.height = height
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'Sezonun son tuvali')
  const ctx = canvas.getContext('2d')
  const data = ctx.createImageData(width, height)
  for (let i = 0; i < values.length; i++) {
    const color = rgba[values.charCodeAt(i)]
    if (!color) throw Error('Tuval rengi geçersiz.')
    data.data.set(color, i * 4)
  }
  ctx.putImageData(data, 0, 0)
  return canvas
}

export async function gallery(api, mode) {
  const world = mode === 'world'
  modal('Sezon galerisi', '<div class="season-gallery"></div>')
  const root = document.querySelector('.season-gallery')
  const isOpen = () => root.isConnected && root.closest('dialog')?.open
  const load = async page => {
    notices(root, 'Sezonlar yükleniyor…')
    try {
      const { items, more } = await api('gallery?page=' + page)
      if (!isOpen()) return
      const fragment = document.createDocumentFragment()
      const modeName = world ? 'Dünya Savaşı' : 'Klasik Tuval'
      fragment.append(make('div', 'gallery-mode', modeName))
      if (items.length === 0) {
        fragment.append(make('p', 'gallery-message', 'İlk sezon tamamlanınca final tuvali ve sonuçları burada yer alacak.'))
      } else {
        const list = make('div', 'gallery-list')
        for (const item of items) {
          const action = button('', () => detail(item, page))
          const info = make('span', 'gallery-list-info')
          const winner = world ? item.leaders.clans[0]?.name : item.leaders.players[0]?.name
          info.append(make('strong', '', 'Sezon ' + item.id),
            make('span', '', date.format(new Date(item.started)) + ' – ' + date.format(new Date(item.closed))))
          action.append(info, make('span', 'gallery-winner', winner || 'Kazanan yok'), make('span', 'gallery-chevron', '›'))
          list.append(action)
        }
        fragment.append(list)
      }
      if (page > 0 || more) {
        const actions = make('div', 'gallery-pagination')
        if (page > 0) actions.append(button('Önceki sayfa', () => load(page - 1)))
        if (more) actions.append(button('Sonraki sayfa', () => load(page + 1)))
        fragment.append(actions)
      }
      root.replaceChildren(fragment)
    } catch {
      if (!isOpen()) return
      notices(root, 'Sezon arşivi yüklenemedi.')
      root.append(button('Tekrar dene', () => load(page)))
    }
  }

  const detail = async (item, page) => {
    const header = make('div', 'gallery-detail-tabs')
    const back = button('‹  Sezonlar', () => load(page))
    const title = make('h3', '', 'Sezon ' + item.id)
    header.append(back, title)
    const tabs = make('div', 'gallery-tabs')
    const stage = make('div', 'gallery-stage')
    const file = 'pixora-' + (world ? 'dunya' : 'klasik') + '-sezon-' + item.id
    const videoUrl = '/api/video?' + new URLSearchParams({ mode: world ? 'world' : 'classic', id: String(item.id) })
    let canvas
    let latest = 0

    async function showBoard() {
      const request = ++latest
      boardTab.setAttribute('aria-pressed', 'true')
      videoTab.setAttribute('aria-pressed', 'false')
      notices(stage, 'Final tuvali yükleniyor…')
      try {
        canvas ||= drawArchive(await api('archive?id=' + encodeURIComponent(item.id)))
        if (!stage.isConnected || request !== latest) return
        stage.replaceChildren(canvas, download(canvas.toDataURL('image/png'), file + '.png', 'Tuvali indir'))
      } catch {
        if (stage.isConnected && request === latest) {
          notices(stage, 'Final tuvali yüklenemedi.')
          stage.append(button('Tekrar dene', showBoard))
        }
      }
    }

    function showVideo() {
      latest++
      boardTab.setAttribute('aria-pressed', 'false')
      videoTab.setAttribute('aria-pressed', 'true')
      if (item.video !== 'mp4' && item.video !== 'gif') {
        notices(stage, !item.leaders.seq ? 'Bu sezonda kaydedilmiş hamle yok.'
          : item.video === 'error' ? 'Sezon videosu oluşturulamadı.'
            : 'Sezon videosu hazırlanıyor. Galeriyi daha sonra yeniden açabilirsin.')
        return
      }
      const media = make(item.video === 'mp4' ? 'video' : 'img', 'gallery-canvas')
      if (item.video === 'mp4') {
        media.controls = true
        media.playsInline = true
        media.preload = 'metadata'
        media.setAttribute('aria-label', 'Sezonun hızlandırılmış videosu')
      } else media.alt = 'Sezonun hızlandırılmış animasyonu'
      media.onerror = () => {
        if (media.isConnected) media.replaceWith(make('p', 'gallery-message', 'Sezon videosu yüklenemedi.'))
      }
      media.src = videoUrl
      stage.replaceChildren(media, download(videoUrl, file + '.' + item.video, 'Videoyu indir'))
    }

    const boardTab = button('Final tuvali', showBoard)
    const videoTab = button('Sezon videosu', showVideo)
    tabs.append(boardTab, videoTab)
    const standings = make('div', 'gallery-standings')
    if (world) standings.append(scoreTable('Klan sıralaması', item.leaders.clans, true))
    standings.append(scoreTable('Oyuncu sıralaması', item.leaders.players, false))
    root.replaceChildren(header, tabs, stage, standings)
    back.focus()
    await showBoard()
  }
  await load(0)
}
