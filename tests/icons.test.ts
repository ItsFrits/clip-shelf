// Checks the committed icon files, which `npm run icons` makes.

import { readFileSync } from 'fs'
import { resolve } from 'path'
import { describe, expect, it } from 'vitest'

const read = (file: string): Buffer => readFileSync(resolve(file))

function pngInfo(png: Buffer): { size: string; chunks: string[] } {
  expect(png.toString('latin1', 1, 4)).toBe('PNG')
  const chunks: string[] = []
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at))
    chunks.push(png.toString('latin1', at + 4, at + 8))
  return { size: `${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, chunks }
}

/** Only the picture itself: no text, dates or other notes about the file. */
function expectImageOnly(png: Buffer): void {
  const other = pngInfo(png).chunks.filter(
    (c) => !['IHDR', 'PLTE', 'tRNS', 'IDAT', 'IEND'].includes(c)
  )
  expect(other).toEqual([])
}

describe('icon files', () => {
  for (const file of ['build/icon.ico', 'resources/icon.ico', 'build/icon-test.ico']) {
    it(`${file} has every size Windows asks for`, () => {
      const ico = read(file)
      const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
        const entry = 6 + 16 * i
        const start = ico.readUInt32LE(entry + 12)
        const png = ico.subarray(start, start + ico.readUInt32LE(entry + 8))
        const size = ico[entry] || 256
        expect(pngInfo(png).size).toBe(`${size}x${size}`)
        expectImageOnly(png)
        return size
      })
      expect(sizes).toEqual([16, 20, 24, 32, 40, 48, 64, 128, 256])
    })
  }

  it('has the large PNG files', () => {
    for (const [file, size] of [
      ['build/icon.png', '1024x1024'],
      ['resources/icon.png', '512x512']
    ]) {
      expect(pngInfo(read(file)).size).toBe(size)
      expectImageOnly(read(file))
    }
  })

  it('has a macOS icon with only image data in it', () => {
    const icns = read('build/icon.icns')
    expect(icns.toString('latin1', 0, 4)).toBe('icns')
    expect(icns.readUInt32BE(4)).toBe(icns.length)
    let entries = 0
    for (let at = 8; at < icns.length; at += icns.readUInt32BE(at + 4)) {
      expectImageOnly(icns.subarray(at + 8, at + icns.readUInt32BE(at + 4)))
      entries++
    }
    expect(entries).toBe(11)
  })
})
