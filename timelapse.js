import { isAbsolute } from 'node:path'
import { Worker } from 'node:worker_threads'
import { W, H } from './public/pixels.js'

let queue = Promise.resolve()

/**
 * Encodes a season without blocking live requests. The input arrays are a
 * chronological, immutable snapshot of the season and its opening board.
 */
export async function renderTimelapse({ pixels, moves, output, width = W, height = H }) {
  if (!isAbsolute(output)) throw new TypeError('Video hedefi mutlak bir dosya yolu olmalı.')
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1
      || width > 1200 || height > 600 || !(pixels instanceof Uint8Array)
      || pixels.length !== width * height
      || !(Array.isArray(moves) || moves instanceof Uint32Array)) {
    throw new TypeError('Video verisi geçersiz.')
  }

  const run = queue.then(() => new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./render-worker.js', import.meta.url), {
      workerData: { pixels, moves, output, width, height },
      execArgv: [],
      resourceLimits: { maxOldGenerationSizeMb: 192 },
    })
    let result
    worker.once('message', value => { result = value })
    worker.once('error', reject)
    worker.once('exit', code => {
      if (code === 0 && result) resolve(result)
      else reject(new Error('Sezon videosu oluşturulamadı.'))
    })
  }))
  queue = run.catch(() => {})
  return run
}
