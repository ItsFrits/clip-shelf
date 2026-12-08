// Makes the icon files of the app from src/shared/logo.ts. Run it with `npm run icons` after
// changing the logo, and commit the result. It draws with an installed Chrome or Edge without
// opening a window, and keeps only the image data in the PNG files.

import { chromium } from '@playwright/test'
import { writeFileSync } from 'fs'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { createServer } from 'vite'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const THEME = 'orange'

const ICO_SIZES = [16, 20, 24, 32, 40, 48, 64, 128, 256]
// The entry types of the macOS icon format, with the pixel size of each.
const ICNS_TYPES = [
  ['icp4', 16],
  ['icp5', 32],
  ['icp6', 64],
  ['ic07', 128],
  ['ic08', 256],
  ['ic09', 512],
  ['ic10', 1024],
  ['ic11', 32],
  ['ic12', 64],
  ['ic13', 256],
  ['ic14', 512]
]

const SIGNATURE_BYTES = 8
const IMAGE_CHUNKS = new Set(['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND'])

/** Throws away every chunk that is not needed to show the picture. */
function imageOnly(png) {
  const kept = [png.subarray(0, SIGNATURE_BYTES)]
  for (let at = SIGNATURE_BYTES; at < png.length;) {
    const size = 12 + png.readUInt32BE(at)
    if (IMAGE_CHUNKS.has(png.toString('latin1', at + 4, at + 8)))
      kept.push(png.subarray(at, at + size))
    at += size
  }
  return Buffer.concat(kept)
}

function ico(images) {
  const header = Buffer.alloc(6 + 16 * images.length)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(images.length, 4)
  let offset = header.length
  images.forEach(({ size, png }, i) => {
    const entry = 6 + 16 * i
    // 0 stands for 256.
    header.writeUInt8(size % 256, entry)
    header.writeUInt8(size % 256, entry + 1)
    header.writeUInt16LE(1, entry + 4)
    header.writeUInt16LE(32, entry + 6)
    header.writeUInt32LE(png.length, entry + 8)
    header.writeUInt32LE(offset, entry + 12)
    offset += png.length
  })
  return Buffer.concat([header, ...images.map((i) => i.png)])
}

function icns(entries) {
  const block = (type, data) => {
    const head = Buffer.alloc(8)
    head.write(type, 0, 'latin1')
    head.writeUInt32BE(data.length + 8, 4)
    return Buffer.concat([head, data])
  }
  return block('icns', Buffer.concat(entries.map(({ type, png }) => block(type, png))))
}

async function loadLogo() {
  const server = await createServer({
    root,
    configFile: false,
    logLevel: 'error',
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true }
  })
  try {
    return await server.ssrLoadModule('/src/shared/logo.ts')
  } finally {
    await server.close()
  }
}

async function launchBrowser() {
  for (const channel of ['chrome', 'msedge']) {
    try {
      return await chromium.launch({ channel, headless: true })
    } catch {
      // Not installed, try the next one.
    }
  }
  return chromium.launch({ headless: true })
}

const { TEST_TILE, logoIconSvg } = await loadLogo()
const browser = await launchBrowser()
const page = await browser.newPage({
  viewport: { width: 1024, height: 1024 },
  deviceScaleFactor: 1
})
const drawn = new Map()

async function png(size, tile) {
  const id = `${size} ${tile ?? ''}`
  if (!drawn.has(id)) {
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block}</style>${logoIconSvg(THEME, size, tile)}`
    )
    const shot = await page.screenshot({
      omitBackground: true,
      clip: { x: 0, y: 0, width: size, height: size }
    })
    drawn.set(id, imageOnly(shot))
  }
  return drawn.get(id)
}

const write = (file, data) => {
  writeFileSync(join(root, file), data)
  console.log(`${file}  ${(data.length / 1024).toFixed(1)} KB`)
}

try {
  const icoImages = []
  for (const size of ICO_SIZES) icoImages.push({ size, png: await png(size) })
  const icnsEntries = []
  for (const [type, size] of ICNS_TYPES) icnsEntries.push({ type, png: await png(size) })

  const icoFile = ico(icoImages)
  write('build/icon.ico', icoFile)
  // The window uses the same file, so Windows can pick the drawing that fits each place.
  write('resources/icon.ico', icoFile)
  write('build/icon.png', await png(1024))
  write('resources/icon.png', await png(512))
  write('build/icon.icns', icns(icnsEntries))

  // For the test copy only. The build folder does not go into the installed app.
  const testImages = []
  for (const size of ICO_SIZES) testImages.push({ size, png: await png(size, TEST_TILE) })
  write('build/icon-test.ico', ico(testImages))
} finally {
  await browser.close()
}
