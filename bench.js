import assert from 'node:assert/strict'
import { once } from 'node:events'
import { get } from 'node:http'
import { performance } from 'node:perf_hooks'
import { game } from './server.js'
import { W, H, index } from './public/pixels.js'

const connections = 100
const placementCount = 20
const classic = '?mode=classic'
const timeout = 30000
const signal = AbortSignal.timeout(timeout)
const active = new Set()
const moves = new Map()
const samples = []
const players = []
let online = 0
let boardCount = 0
let largestBoard = { width: 0, height: 0 }
let expansionEvents = 0
let serverError
let done

function eventReceived(player, name, data) {
  if (name === 'refresh') {
    if (player === players[0]) expansionEvents++
    return
  }
  if (name === 'online') {
    // The first stream sees all subsequent joins as well as its own.
    if (player === players[0]) online = typeof data === 'number' ? data : data.online ?? data.count
    return
  }
  if (name === 'board') {
    assert.equal(player.ready, false, 'Unexpected second board snapshot')
    assert.equal(Buffer.from(data.pixels, 'base64').length, data.width * data.height, 'Incorrect board size')
    if (data.width > largestBoard.width) largestBoard = { width: data.width, height: data.height }
    player.ready = true
    boardCount++
    return
  }
  if (name !== 'move') return
  const key = data.y * W + data.x
  const move = moves.get(key)
  assert.ok(move, 'Received a move outside the test workload')
  assert.equal(data.color, move.color)
  assert.ok(!player.received.has(key), 'Duplicate move on a single stream')
  player.received.set(key, data.seq)
  samples.push(performance.now() - move.sentAt)
  if (samples.length === connections * placementCount) done?.()
}

async function send(base, route, cookie, data) {
  const headers = cookie ? { cookie } : {}
  if (data) headers['Content-Type'] = 'application/json'
  const response = await fetch(base + '/api/' + route, {
    signal,
    headers,
    method: data ? 'POST' : 'GET',
    body: data ? JSON.stringify(data) : undefined
  })
  const body = await response.json()
  assert.equal(response.status, 200, JSON.stringify(body))
  return { response, body }
}

async function connect(base, player) {
  return new Promise((resolve, reject) => {
    const streamRequest = get(base + '/api/live' + classic, {
      agent: false, headers: { cookie: player.cookie }, signal
    }, response => {
      let partial = ''
      const fail = error => {
        serverError ??= error
        reject(error)
        done?.()
      }
      if (response.statusCode !== 200) {
        response.resume()
        return fail(new Error('SSE status ' + response.statusCode))
      }
      response.setEncoding('utf8')
      response.on('error', fail)
      response.on('end', () => fail(new Error('Movement stream closed early')))
      response.on('data', chunk => {
        try {
          partial += chunk
          for (;;) {
            const end = partial.indexOf('\n\n')
            if (end < 0) break
            const packet = partial.slice(0, end)
            partial = partial.slice(end + 2)
            const lines = packet.split('\n')
            const event = lines.find(line => line.startsWith('event: '))
            if (!event) continue
            const data = lines.filter(line => line.startsWith('data: ')).map(line => line.slice(6)).join('\n')
            eventReceived(player, event.slice(7), JSON.parse(data))
            if (player.ready) resolve()
          }
        } catch (error) {
          fail(error)
        }
      })
    })
    active.add(streamRequest)
    streamRequest.on('close', () => active.delete(streamRequest))
    streamRequest.on('error', error => {
      serverError ??= error
      reject(error)
      done?.()
    })
  })
}

function quantile(sorted, fraction) {
  return sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(2)
}

async function run() {
  const server = game({ file: ':memory:', blank: true, limits: false, env: {} })
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const base = 'http://127.0.0.1:' + server.address().port
    for (let start = 0; start < connections; start += 10) {
      const batch = await Promise.all(Array.from({ length: Math.min(10, connections - start) }, async () => {
        const { response } = await send(base, 'join')
        const cookie = response.headers.getSetCookie().find(value => /^park[^=]*=/.test(value))?.split(';')[0]
        assert.ok(cookie, 'No session cookie from join')
        return { cookie, ready: false, received: new Map() }
      }))
      players.push(...batch)
      await Promise.all(batch.map(player => connect(base, player)))
    }
    // Join and online events share a stream but can arrive in separate TCP chunks.
    while (online !== connections && !signal.aborted && !serverError) {
      await new Promise(resolve => setTimeout(resolve, 10))
    }
    signal.throwIfAborted()
    if (serverError) throw serverError
    assert.equal(boardCount, connections)
    assert.deepEqual(largestBoard, { width: W + 300, height: H + 150 })
    assert.equal(expansionEvents, 5)
    assert.equal(new Set(players.map(player => player.cookie)).size, connections)

    const results = await Promise.all(players.slice(0, placementCount).map(async (player, x) => {
      const move = { x, y: 0, color: index.r }
      moves.set(x, { ...move, sentAt: performance.now() })
      const { body } = await send(base, 'place' + classic, player.cookie, move)
      assert.equal(body.x, x)
      assert.equal(body.y, move.y)
      assert.equal(body.color, move.color)
      assert.ok(Number.isInteger(body.seq))
      return body
    }))
    if (samples.length !== connections * placementCount && !serverError) {
      signal.throwIfAborted()
      await new Promise((resolve, reject) => {
        done = resolve
        signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      })
    }
    if (serverError) throw serverError
    assert.equal(samples.length, connections * placementCount)
    for (const player of players) {
      assert.equal(player.received.size, placementCount)
      for (const move of results) assert.equal(player.received.get(move.x), move.seq)
    }
    samples.sort((a, b) => a - b)
    console.log(JSON.stringify({
      players: connections, moves: placementCount, deliveries: samples.length,
      board: largestBoard, expansions: expansionEvents,
      latencyMs: { p50: Number(quantile(samples, .5)), p95: Number(quantile(samples, .95)), p99: Number(quantile(samples, .99)) }
    }, null, 2))
  } finally {
    for (const request of active) request.destroy()
    if (server.listening) {
      await new Promise(resolve => {
        server.close(resolve)
        server.closeAllConnections()
      })
    }
  }
}

if (process.argv.length > 2) {
  console.error('Yerel denemeyi ek argüman vermeden başlat.\n  node bench.js')
  process.exitCode = 1
} else {
  await run().catch(error => {
    console.error(error)
    process.exitCode = 1
  })
}
