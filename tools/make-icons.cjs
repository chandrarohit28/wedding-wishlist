// Generate simple PWA icons as PNGs without external deps.
// Draws a warm rounded square with two overlapping wedding rings.
const fs = require('fs')
const path = require('path')
const zlib = require('zlib')

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  }
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length, 0)
  const typeBuf = Buffer.from(type, 'ascii')
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([len, typeBuf, data, crc])
}

function makePng(size) {
  // RGBA pixel buffer
  const px = Buffer.alloc(size * size * 4)

  const cx = size / 2
  const cy = size / 2
  const cornerR = size * 0.22

  // ring geometry: two circles side by side
  const ringR = size * 0.17
  const ringW = size * 0.055
  const leftX = cx - size * 0.12
  const rightX = cx + size * 0.12
  const ringY = cy - size * 0.03

  // colors — WishList: cream ground, terracotta rings, sage check
  const bgTop = [250, 246, 240]
  const bgBot = [243, 231, 218]
  const ring = [192, 91, 77]
  const ring2 = [185, 138, 47]

  function inRounded(x, y) {
    const m = size * 0.06
    const x0 = m, y0 = m, x1 = size - m, y1 = size - m
    const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0
    const dy = y < y0 ? y0 - y : y > y1 ? y - y1 : 0
    if (dx === 0 && dy === 0) return true
    if (x < x0 && y < y0) return (x - (x0 - cornerR)) ** 2 + (y - (y0 - cornerR)) ** 2 <= cornerR * cornerR
    if (x > x1 && y < y0) return (x1 + cornerR - x) ** 2 + (y - (y0 - cornerR)) ** 2 <= cornerR * cornerR
    if (x < x0 && y > y1) return (x - (x0 - cornerR)) ** 2 + (y1 + cornerR - y) ** 2 <= cornerR * cornerR
    if (x > x1 && y > y1) return (x1 + cornerR - x) ** 2 + (y1 + cornerR - y) ** 2 <= cornerR * cornerR
    return false
  }

  function ringDist(x, y) {
    const dL = Math.abs(Math.hypot(x - leftX, y - ringY) - ringR)
    const dR = Math.abs(Math.hypot(x - rightX, y - ringY) - ringR)
    return Math.min(dL, dR)
  }

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4
      if (!inRounded(x, y)) {
        px[i + 3] = 0
        continue
      }
      // vertical background gradient
      const t = y / size
      const r = bgTop[0] + (bgBot[0] - bgTop[0]) * t
      const g = bgTop[1] + (bgBot[1] - bgTop[1]) * t
      const b = bgTop[2] + (bgBot[2] - bgTop[2]) * t
      const d = ringDist(x, y)
      const band = ringW
      if (d < band) {
        // which ring?
        const useSecond = Math.hypot(x - rightX, y - ringY) <= Math.hypot(x - leftX, y - ringY)
        const c = useSecond ? ring2 : ring
        // soft edge
        const alpha = d < band * 0.7 ? 255 : Math.round(255 * (1 - (d - band * 0.7) / (band * 0.3)))
        const a = alpha / 255
        px[i] = Math.round(r * (1 - a) + c[0] * a)
        px[i + 1] = Math.round(g * (1 - a) + c[1] * a)
        px[i + 2] = Math.round(b * (1 - a) + c[2] * a)
        px[i + 3] = 255
      } else {
        px[i] = r
        px[i + 1] = g
        px[i + 2] = b
        px[i + 3] = 255
      }
    }
  }

  // build PNG
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8 // bit depth
  ihdr[9] = 6 // color type RGBA
  const ihdrChunk = chunk('IHDR', ihdr)

  // raw image data with filter byte 0 per row
  const raw = Buffer.alloc(size * (size * 4 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    px.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  const idat = chunk('IDAT', zlib.deflateSync(raw, { level: 9 }))
  const iend = chunk('IEND', Buffer.alloc(0))

  return Buffer.concat([sig, ihdrChunk, idat, iend])
}

const outDir = path.join(__dirname, '..', 'public', 'icons')
fs.mkdirSync(outDir, { recursive: true })
fs.writeFileSync(path.join(outDir, 'icon-192.png'), makePng(192))
fs.writeFileSync(path.join(outDir, 'icon-512.png'), makePng(512))
fs.writeFileSync(path.join(outDir, 'apple-touch-icon.png'), makePng(180))
console.log('Wrote icons to', outDir)
