import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { renderTimelapse } from '../timelapse.js'
import { H, W, palette } from '../public/pixels.js'

function decodeGif(bytes) {
  assert.equal(bytes.subarray(0, 6).toString(), 'GIF89a')
  const width = bytes.readUInt16LE(6), height = bytes.readUInt16LE(8)
  const frames = []
  let offset = 13 + 3 * (1 << ((bytes[10] & 7) + 1))
  function blocks() {
    const pieces = []
    for (let size = bytes[offset++]; size !== 0; size = bytes[offset++]) {
      pieces.push(bytes.subarray(offset, offset + size))
      offset += size
    }
    return Buffer.concat(pieces)
  }

  let delay
  while (bytes[offset] !== 0x3b) {
    if (bytes[offset++] === 0x21) {
      const type = bytes[offset++]
      const data = blocks()
      if (type === 0xf9) delay = data.readUInt16LE(1)
      continue
    }
    assert.equal(bytes[offset - 1], 0x2c)
    assert.equal(bytes.readUInt16LE(offset + 4), width)
    assert.equal(bytes.readUInt16LE(offset + 6), height)
    offset += 9
    const start = bytes[offset++], clear = 1 << start
    const data = blocks()
    let bits, entries, previous, bit = 0
    const image = []
    while (bit < data.length * 8) {
      bits ??= start + 1
      const code = Array.from({ length: bits }, (_, index) => index + bit)
        .reduce((sum, pos, index) => sum | ((data[pos >> 3] >> (pos & 7)) & 1) << index, 0)
      bit += bits
      if (code === clear) {
        entries = Array.from({ length: clear + 2 }, (_, index) => [index])
        bits = start + 1
        previous = null
        continue
      }
      if (code === clear + 1) break
      const phrase = entries[code] ?? [...previous, previous[0]]
      assert.ok(code <= entries.length)
      image.push(...phrase)
      if (previous && entries.length < 4096) {
        entries.push([...previous, phrase[0]])
        if (entries.length === (1 << bits) && bits < 12) bits++
      }
      previous = phrase
    }
    assert.equal(image.length, width * height)
    frames.push({ delay, image: Uint8Array.from(image) })
  }
  return frames
}

test('GIF preserves opening and final pixels across LZW width changes', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'park-video-'))
  const before = process.env.FFMPEG_PATH
  process.env.FFMPEG_PATH = join(folder, 'missing-ffmpeg')
  try {
    let seed = 872649
    const pixels = Uint8Array.from({ length: W * H }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return (seed >>> 8) % palette.length
    })
    const color = (pixels[1] + 1) % palette.length
    const output = join(folder, 'season')
    const result = await renderTimelapse({ pixels, moves: [{ x: 1, y: 0, color }], output })
    assert.deepEqual(result, { path: output + '.gif', type: 'image/gif' })
    const frames = decodeGif(await readFile(result.path))
    assert.equal(frames.length, 2)
    assert.deepEqual(frames[0].image, pixels)
    const expected = pixels.slice()
    expected[1] = color
    assert.deepEqual(frames[1].image, expected)
    assert.ok(frames[1].delay > frames[0].delay)
    assert.deepEqual(await readdir(folder), ['season.gif'])
  } finally {
    if (before === undefined) delete process.env.FFMPEG_PATH
    else process.env.FFMPEG_PATH = before
    await rm(folder, { recursive: true, force: true })
  }
})

test('packed moves limit the frame count and preserve the last coordinate', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'park-video-'))
  const before = process.env.FFMPEG_PATH
  process.env.FFMPEG_PATH = join(folder, 'missing-ffmpeg')
  try {
    const pixels = new Uint8Array(8)
    const output = join(folder, 'season')
    const moves = new Uint32Array(1001).fill(3 * 256 + 1)
    moves[moves.length - 1] = 7 * 256 + 4
    const result = await renderTimelapse({ pixels, moves, width: 4, height: 2, output })
    const frames = decodeGif(await readFile(result.path))
    assert.equal(frames.length, 121)
    assert.equal(frames.at(-1).image[7], 4)

    await assert.rejects(renderTimelapse({
      pixels, moves: new Uint32Array([8 * 256]), width: 4, height: 2, output: join(folder, 'invalid'),
    }), /Geçersiz|geçersiz/)
    assert.deepEqual(await readdir(folder), ['season.gif'])
  } finally {
    if (before === undefined) delete process.env.FFMPEG_PATH
    else process.env.FFMPEG_PATH = before
    await rm(folder, { recursive: true, force: true })
  }
})
