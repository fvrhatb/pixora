import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { mkdir, open, rename, rm } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname } from 'node:path'
import { promisify } from 'node:util'
import { parentPort, workerData } from 'node:worker_threads'
import { palette } from './public/pixels.js'

const run = promisify(execFile)
const require = createRequire(import.meta.url)
const { pixels, moves, output, width, height } = workerData
const colors = palette.length
const paletteBits = Math.max(2, Math.ceil(Math.log2(colors)))
const clear = 1 << paletteBits
const stop = clear + 1

function short(...values) {
  const buffer = Buffer.alloc(values.length * 2)
  values.forEach((value, index) => buffer.writeUInt16LE(value, index * 2))
  return buffer
}

function compressed(board) {
  // GIF stores LZW codes with the least-significant bit first.
  const dictionary = new Map()
  const raw = Buffer.alloc(board.length * 2 + 4)
  let next = stop + 1
  let bits = paletteBits + 1
  let length = 0, used = 0, carry = 0

  function emit(value) {
    carry |= value << used
    used += bits
    while (used >= 8) {
      raw[length++] = carry & 255
      carry >>>= 8
      used -= 8
    }
  }

  emit(clear)
  let prefix = board[0]
  for (let index = 1; index < board.length; index++) {
    const symbol = board[index]
    const key = (prefix << 8) | symbol
    const existing = dictionary.get(key)
    if (existing !== undefined) {
      prefix = existing
      continue
    }

    emit(prefix)
    if (next === (1 << bits) && bits < 12) bits++
    if (next < 4096) {
      dictionary.set(key, next++)
    } else {
      emit(clear)
      dictionary.clear()
      next = stop + 1
      bits = paletteBits + 1
    }
    prefix = symbol
  }

  emit(prefix)
  if (next === (1 << bits) && bits < 12) bits++
  emit(stop)
  if (used) raw[length++] = carry

  const blocks = [Buffer.from([paletteBits])]
  for (let offset = 0; offset < length; offset += 255) {
    const block = raw.subarray(offset, Math.min(offset + 255, length))
    blocks.push(Buffer.from([block.length]), block)
  }
  return Buffer.concat([...blocks, Buffer.from([0])])
}

async function encodeGif(file) {
  if (pixels.some(color => color >= colors)) throw new TypeError('Geçersiz başlangıç rengi.')
  const colorTable = Buffer.alloc(clear * 3)
  palette.forEach((color, index) => {
    colorTable.writeUIntBE(parseInt(color.slice(1), 16), index * 3, 3)
  })
  const flags = 0x80 | 0x70 | (paletteBits - 1)
  const signature = Buffer.from('GIF89a')
  const loop = Buffer.from('21ff0b4e45545343415045322e300301000000', 'hex')
  await file.writev([signature, short(width, height), Buffer.from([flags, 0, 0]), colorTable, loop])

  async function frame(ticks) {
    const control = Buffer.concat([Buffer.from([0x21, 0xf9, 4, 4]), short(ticks), Buffer.from([0, 0])])
    const descriptor = Buffer.concat([Buffer.from([0x2c]), short(0, 0, width, height), Buffer.from([0])])
    await file.writev([control, descriptor, compressed(pixels)])
  }

  // Full board keyframes, sampled by equal numbers of moves. Hold the final image.
  const sections = Math.min(moves.length, 120)
  await frame(sections ? 60 : 250)
  const packed = moves instanceof Uint32Array
  let cursor = 0
  for (let section = 1; section <= sections; section++) {
    const until = Math.ceil(section * moves.length / sections)
    while (cursor < until) {
      const move = moves[cursor++]
      if (packed) {
        const position = move >>> 8, color = move & 255
        if (position >= pixels.length || color >= colors) throw new TypeError('Sezon hamlesi geçersiz.')
        pixels[position] = color
        continue
      }
      const { x, y, color } = move
      if (!Number.isInteger(x) || x < 0 || x >= width || !Number.isInteger(y) || y < 0
          || y >= height || !Number.isInteger(color) || color < 0 || color >= colors) {
        throw new TypeError('Sezon hamlesi geçersiz.')
      }
      pixels[x + y * width] = color
    }
    await frame(section === sections ? 250 : sections < 8 ? 35 : 10)
  }
  await file.write(Buffer.from([0x3b]))
}

function ffmpegPath() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH
  for (const name of ['@ffmpeg-installer/ffmpeg', 'ffmpeg-static']) {
    try {
      const installed = require(name)
      if (installed?.path || typeof installed === 'string') return installed?.path || installed
    } catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error
    }
  }
  return 'ffmpeg'
}

const prefix = output + '.' + randomUUID()
const draftGif = prefix + '.gif'
const draftVideo = prefix + '.mp4'
await mkdir(dirname(output), { recursive: true })
try {
  const file = await open(draftGif, 'wx', 0o600)
  try {
    await encodeGif(file)
  } finally {
    await file.close()
  }

  let video = false
  try {
    const scale = Math.min(3, Math.max(1, Math.floor(1280 / width)))
    await run(ffmpegPath(), [
      '-nostdin', '-loglevel', 'error', '-ignore_loop', '1', '-i', draftGif,
      '-vf', 'scale='+ (width * scale) + ':' + (height * scale)
        + ':flags=neighbor,pad=ceil(iw/2)*2:ceil(ih/2)*2,fps=20,tpad=stop_mode=clone:stop_duration=2.4',
      '-an', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-threads', '2',
      '-crf', '16', '-preset', 'fast', '-movflags', '+faststart', draftVideo,
    ], { timeout: 60000, windowsHide: true })
    video = true
  } catch {
    // Deployments without FFmpeg retain the complete animation as a GIF.
  }

  const extension = video ? '.mp4' : '.gif'
  await rename(video ? draftVideo : draftGif, output + extension)
  parentPort.postMessage({ path: output + extension, type: video ? 'video/mp4' : 'image/gif' })
} finally {
  await Promise.all([draftGif, draftVideo].map(path => rm(path, { force: true })))
}
