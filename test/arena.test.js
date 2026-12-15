import assert from 'node:assert/strict'
import { once } from 'node:events'
import { test } from 'node:test'
import { W, H, index } from '../public/pixels.js'
import { game } from '../server.js'
import { worldMap } from '../world.js'

const adminKey = 'test-only-key'
const enemyLand = worldMap().land
const firstLandIndex = enemyLand.findIndex(Boolean)
const firstLand = { x: firstLandIndex % W, y: Math.floor(firstLandIndex / W) }
const secondLandIndex = enemyLand.findIndex((cell, i) => cell && i > firstLandIndex)
const secondLand = { x: secondLandIndex % W, y: Math.floor(secondLandIndex / W) }

async function start(t, options = {}) {
  let time = 10000
  const server = game({ blank: true, now: () => time, adminKey, env: {}, ...options })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const origin = 'http://127.0.0.1:' + server.address().port
  t.after(async () => {
    await new Promise(resolve => {
      server.close(resolve)
      server.closeAllConnections()
    })
  })

  async function call(action, { player, mode = 'classic', data, params = {}, key, status = 200 } = {}) {
    const url = new URL('/api/' + action, origin)
    url.search = new URLSearchParams({ mode, ...params })
    const headers = data ? { 'Content-Type': 'application/json' } : {}
    if (player) headers.cookie = player
    if (key !== undefined) headers['x-park-key'] = key
    const response = await fetch(url, {
      method: data ? 'POST' : 'GET', body: data ? JSON.stringify(data) : undefined, headers
    })
    const body = await response.json()
    assert.equal(response.status, status, action + ' · ' + JSON.stringify(body))
    return { body, response }
  }
  async function api(action, options) {
    return (await call(action, options)).body
  }
  async function join() {
    const { response } = await call('join')
    const cookie = response.headers.get('set-cookie')?.split(';')[0]
    assert.ok(cookie)
    return cookie
  }
  async function live(player, mode = 'classic') {
    const controller = new AbortController()
    t.after(() => controller.abort())
    const response = await fetch(origin + '/api/live?mode=' + mode, {
      headers: { cookie: player }, signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)])
    })
    assert.equal(response.status, 200)
    const stream = response.body.pipeThrough(new TextDecoderStream()).getReader()
    let pending = ''
    async function read(wanted) {
      for (;;) {
        const end = pending.indexOf('\n\n')
        if (end < 0) {
          const chunk = await stream.read()
          assert.ok(!chunk.done, 'Stream ended before ' + wanted)
          pending += chunk.value
          continue
        }
        const [event, payload] = pending.slice(0, end).split('\n')
        pending = pending.slice(end + 2)
        if (event === 'event: ' + wanted) return JSON.parse(payload.slice('data: '.length))
      }
    }
    return { read, board: await read('board'), close: () => controller.abort() }
  }
  async function clan(player, name, tag) {
    const { colors } = await api('clans', { player })
    return (await api('clans', { player, data: {
      action: 'create', name, tag, color: colors[0], logo: 0
    } })).clan
  }
  return { api, join, live, clan, advance: ms => { time += ms } }
}

test('classic and world keep separate pixels, histories, and scores', async t => {
  const app = await start(t)
  const a = await app.join(), b = await app.join()
  const classic = await app.live(a), world = await app.live(b, 'world')
  assert.equal(classic.board.mode, 'classic')
  assert.equal(world.board.mode, 'world')
  assert.equal(classic.board.land, undefined)
  assert.deepEqual(Buffer.from(world.board.land, 'base64'), Buffer.from(enemyLand))
  const pixel = { ...firstLand, color: index.v }
  const classicMove = await app.api('place', { player: a, data: pixel })
  assert.equal(classicMove.seq, 1)
  assert.equal(await classic.read('move').then(move => move.color), index.v)
  const worldHistory = await app.api('history', { player: b, mode: 'world' })
  assert.deepEqual(worldHistory.moves, [])
  await app.api('place', { player: b, mode: 'world', data: firstLand, status: 403 })
  const group = await app.clan(b, 'Mavi Ada', 'MAVI')
  await app.api('place', { player: b, mode: 'world', data: { x: 0, y: 0 }, status: 400 })
  const worldMove = await app.api('place', { player: b, mode: 'world', data: pixel })
  assert.equal(worldMove.seq, 1)
  assert.equal(worldMove.color, group.color)
  assert.equal(worldMove.clan, group.id)
  assert.equal(await world.read('move').then(move => move.player), world.board.me.id)
  const classicTop = await app.api('top', { player: a })
  const worldTop = await app.api('top', { player: a, mode: 'world' })
  assert.deepEqual(classicTop.players.map(p => p.id), [classic.board.me.id])
  assert.deepEqual(worldTop.players.map(p => p.id), [world.board.me.id])
  assert.equal(worldTop.clans[0].area, 1)
})

test('clan members reserve distinct raid cells and accepted alliances protect land', async t => {
  const app = await start(t)
  const a = await app.join(), b = await app.join(), c = await app.join()
  const group = await app.clan(a, 'Mavi Ada', 'MAVI')
  const rival = await app.clan(c, 'Kuzey Ormanı', 'KUZEY')
  const invite = await app.api('invite', { player: b, params: { code: group.code } })
  assert.equal(invite.id, group.id)
  assert.equal(invite.code, undefined)
  await app.api('clans', { player: b, data: { action: 'join', id: group.id } })
  let roster = await app.api('clans', { player: b })
  assert.equal(roster.members.length, 2)
  assert.equal(roster.own.leader, group.leader)
  const plan = { x: 9, y: 9, w: 2, h: 1, cells: [index.r, index.r] }
  const raid = { x: 9, y: 9, delay: 5, color: index.r, pattern: plan }
  await app.api('raid', { player: b, data: raid, status: 403 })
  const started = await app.api('raid', { player: a, data: raid })
  const first = await app.api('task', { player: a, data: {} })
  const second = await app.api('task', { player: b, data: {} })
  assert.equal(first.remaining, 2)
  assert.equal(second.remaining, 2)
  assert.equal(first.starts, started.raid.starts)
  assert.deepEqual([first.task.x, second.task.x], [9, 10])
  assert.equal((await app.api('task', { player: b, data: {} })).task.x, 10)
  app.advance(5000)
  await app.api('place', { player: a, data: first.task })
  assert.equal((await app.api('task', { player: b, data: {} })).remaining, 1)
  const hud = await app.api('overlay', { params: { clan: group.id } })
  assert.equal(hud.clan.members, 2)
  assert.equal(hud.total, 1)
  assert.equal(hud.raid.x, 9)

  const world = { mode: 'world' }
  await app.api('place', { ...world, player: b, data: firstLand })
  app.advance(5000)
  await app.api('place', { ...world, player: a, data: secondLand })
  await app.api('clans', { player: a, data: { action: 'offer', id: rival.id } })
  await app.api('clans', { player: a, data: { action: 'accept', id: rival.id }, status: 409 })
  await app.api('clans', { player: c, data: { action: 'accept', id: group.id } })
  await app.api('place', { ...world, player: c, data: firstLand, status: 409 })
  assert.deepEqual((await app.api('top', { ...world, player: a })).clans.map(c => c.area), [2])
  await app.api('clans', { player: c, data: { action: 'cancel', id: group.id } })
  const changed = await app.api('place', { ...world, player: c, data: firstLand })
  assert.equal(changed.prevClan, group.id)
  assert.deepEqual((await app.api('top', { ...world, player: a })).clans.map(c => [c.id, c.area]), [
    [group.id, 1], [rival.id, 1]
  ])
  await app.api('clans', { player: a, data: { action: 'leave' } })
  roster = await app.api('clans', { player: b })
  assert.equal(roster.members.length, 1)
  assert.equal(roster.own.leader, roster.members[0].id)
})

test('a season archives both boards and starts fresh at the configured time', async t => {
  const app = await start(t, { seasonMs: 10000 })
  const player = await app.join()
  const group = await app.clan(player, 'Mavi Ada', 'MAVI')
  const { season } = await app.api('overlay')
  const pixel = { x: 2, y: 3, color: index.r, season: season.id }
  await app.api('place', { player, data: pixel })
  app.advance(5000)
  await app.api('place', { player, mode: 'world', data: { ...firstLand, season: season.id } })
  app.advance(5000)
  const newSeason = (await app.api('overlay')).season
  assert.notEqual(newSeason.id, season.id)
  const classic = await app.api('gallery', { player })
  const world = await app.api('gallery', { player, mode: 'world' })
  assert.equal(classic.items[0].id, season.id)
  assert.equal(world.items[0].leaders.clans[0].id, group.id)
  assert.equal(world.items[0].leaders.clans[0].area, 1)
  assert.equal(classic.items[0].closed, season.ends)
  const archive = await app.api('archive', { player, params: { id: season.id } })
  assert.equal(Buffer.from(archive.pixels, 'base64')[pixel.x + pixel.y * archive.width], pixel.color)
  assert.deepEqual((await app.api('top', { player })).players, [])
  assert.equal((await app.api('top', { player, mode: 'world' })).total, 0)
  await app.api('place', { player, data: pixel, status: 409 })
})

test('reports deduplicate, moderation restores ownership, and a ban survives reconnect', async t => {
  const app = await start(t)
  const admin = await app.join(), a = await app.join(), b = await app.join()
  const first = await app.clan(a, 'Mavi Ada', 'MAVI')
  const second = await app.clan(b, 'Kuzey Ormanı', 'KUZEY')
  const world = { mode: 'world' }
  await app.api('place', { ...world, player: a, data: firstLand })
  const overwritten = await app.api('place', { ...world, player: b, data: firstLand })
  assert.equal(overwritten.clan, second.id)
  const complaint = { seq: overwritten.seq, reason: 'Uygunsuz çizim' }
  await app.api('report', { ...world, player: a, data: complaint })
  await app.api('report', { ...world, player: a, data: complaint })
  await app.api('admin', { ...world, player: admin, key: 'incorrect', status: 403 })
  const auth = { ...world, player: admin, key: adminKey }
  const { reports, season } = await app.api('admin', auth)
  assert.equal(reports.length, 1)
  assert.equal(reports[0].player, overwritten.player)
  const undo = { ...firstLand, action: 'undo', seq: overwritten.seq, season: season.id }
  await app.api('admin', { ...auth, data: undo })
  const cell = (await app.api('cell', { ...world, player: a, params: firstLand })).move
  assert.equal(cell.clan, first.id)
  assert.equal(cell.color, first.color)
  assert.equal(cell.undo, 1)
  assert.deepEqual((await app.api('admin', auth)).reports, [])
  await app.api('admin', { ...auth, data: undo, status: 409 })

  await app.api('admin', { ...auth, data: { action: 'ban', player: overwritten.player } })
  const reconnect = await app.live(b, 'world')
  assert.equal(reconnect.board.banned, true)
  app.advance(5000)
  await app.api('place', { ...world, player: b, data: secondLand, status: 403 })
  await app.api('admin', { ...auth, data: { action: 'unban', player: overwritten.player } })
  await app.api('admin', { ...auth, data: { action: 'pause' } })
  await app.api('place', { ...world, player: b, data: secondLand, status: 423 })
  await app.api('admin', { ...auth, data: { action: 'resume' } })
  await app.api('place', { ...world, player: b, data: secondLand })
})

test('only distinct classic players trigger expansion and existing artwork survives it', async t => {
  const app = await start(t)
  const a = await app.join(), b = await app.join(), c = await app.join()
  const classic = await app.live(a)
  await app.live(a)
  await app.live(b, 'world')
  const other = await app.live(b)
  assert.equal(other.board.width, W)
  const point = { x: W - 1, y: H - 1, color: index.v }
  await app.api('place', { player: a, data: point })
  const expanded = await app.live(c)
  assert.equal(expanded.board.width, W + 60)
  assert.equal(expanded.board.height, H + 30)
  assert.equal(Buffer.from(expanded.board.pixels, 'base64')[point.x + point.y * expanded.board.width], point.color)
  assert.match((await classic.read('refresh')).message, /360/)
  const world = await app.live(c, 'world')
  assert.equal(world.board.width, W)
  assert.equal(world.board.height, H)
  const newPoint = { x: W + 4, y: H + 4, color: index.r }
  await app.api('place', { player: c, data: newPoint })
  await app.api('cell', { mode: 'world', player: c, params: newPoint, status: 400 })
})
