import sharp from 'sharp'

// Две карты одной и той же физической поверхности используют общий масштаб рисок.
// Зерно воспроизводимо, поэтому сборка не требует загрузки файлов из фотобанка.
let seed = 17391
const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
const size = 4096
const grain = Buffer.alloc(size * size)
const lathe = Buffer.alloc(size * size)
const marks = Array.from({ length: 6000 }, () => random() * 28)
for (let y = 0; y < size; y++) {
  const v = y - size / 2
  const brush = random() * 11
  for (let x = 0; x < size; x++) {
    const u = x - size / 2,
      i = y * size + x
    const glint = random() + random() - 1
    const r = Math.sqrt(u * u + v * v)
    grain[i] = Math.round(181 + brush + glint * 27 + Math.sin(y * 0.28) * 1.6)
    // Точение оставляет концентрические следы и меняет направление блика по радиусу.
    const a = Math.atan2(v, u)
    const lit = 0.53 * Math.cos(2 * a + 1.6) + 0.3 * Math.sin(4 * a - 0.8) + 0.17 * Math.cos(8 * a + 1)
    lathe[i] = Math.min(
      255,
      Math.round(174 + 54 * lit + marks[Math.floor(r * 1.6)] + glint * 20 + 5 * Math.sin(r * 0.8)),
    )
  }
}
for (const [name, map] of [
  ['alloy', grain],
  ['spun', lathe],
]) {
  const input = sharp(map, { raw: { width: size, height: size, channels: 1 } })
  await input
    .clone()
    .webp({ quality: 72, effort: 5 })
    .toFile('public/' + name + '-4k.webp')
  await input
    .resize(768, 768)
    .webp({ quality: 90 })
    .toFile('public/' + name + '.webp')
}
