import QRCode from 'qrcode'
import { hitsAt, arrangedBars, atBar } from './model.ts'
import { colors, pitch } from './radial.ts'
import type { Song } from './types.ts'

const keyNames = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const face = '"Manrope Variable", sans-serif'
const mono = '"IBM Plex Mono", monospace'

export async function makePoster(song: Song, url: string) {
  const cover = new Image()
  cover.src = import.meta.env.BASE_URL + 'sleeves.webp'
  const [qr] = await Promise.all([
    QRCode.toCanvas(url, { errorCorrectionLevel: 'M', scale: 7, margin: 4 }),
    cover.decode(),
    document.fonts.load('800 90px ' + face, song.name),
    document.fonts.load('500 38px ' + mono),
  ])
  const paper = document.createElement('canvas')
  paper.width = 1600
  paper.height = 2000
  const c = paper.getContext('2d')!
  const ink = '#161618',
    base = '#f4f1e9'
  c.fillStyle = base
  c.fillRect(0, 0, paper.width, paper.height)
  const art = (x: number, y: number, size: number) => {
    const w = cover.naturalWidth / 3
    c.drawImage(cover, (song.preset % 3) * w, Math.floor(song.preset / 3) * w, w, w, x, y, size, size)
  }
  c.fillStyle = ink
  c.font = '800 79px ' + face
  c.fillText('Pulsefold', 79, 132)
  c.textAlign = 'right'
  c.font = '500 38px ' + mono
  const bars = arrangedBars(song)
  c.fillText(
    (bars ? bars + ' BARS' : '16 STEPS') +
      '   /   ' +
      song.bpm +
      ' BPM   /   ' +
      keyNames[song.root] +
      ' MIN',
    1518,
    122,
  )
  c.textAlign = 'left'
  art(80, 194, 1440)
  c.save()
  c.translate(800, 914)
  // Геометрия диска кодирует именно итоговый микс. Яркость сектора зависит от силы удара.
  const circle = (r: number, fill: string) => {
    c.beginPath()
    c.arc(0, 0, r, 0, Math.PI * 2)
    c.fillStyle = fill
    c.fill()
  }
  circle(578, 'rgba(11,12,14,.91)')
  for (let i = 0; i < 16; i++) {
    const hits = bars
      ? Array.from({ length: bars }, (_, b) => hitsAt(atBar(song, b), i)).flat()
      : hitsAt(song, i)
    const angle = i * pitch - Math.PI / 2
    for (let voice = 0; voice < 5; voice++) {
      const velocity = hits.reduce((sum, h) => sum + (h.voice === voice ? h.velocity : 0), 0) / (bars || 1)
      c.beginPath()
      c.lineWidth = 61
      c.arc(0, 0, 510 - voice * 74, angle - pitch * 0.46, angle + pitch * 0.46)
      c.strokeStyle = velocity ? colors[voice] : '#ffffff1f'
      c.globalAlpha = velocity ? 0.52 + 0.48 * velocity : 1
      c.stroke()
      c.globalAlpha = 1
    }
    c.save()
    c.rotate(angle)
    c.fillStyle = base
    c.fillRect(552, -2, i % 4 === 0 ? 25 : 10, 4)
    c.restore()
  }
  circle(170, base)
  c.save()
  c.beginPath()
  c.arc(0, 0, 161, 0, Math.PI * 2)
  c.clip()
  art(-161, -161, 322)
  c.restore()
  circle(19, ink)
  c.restore()
  c.fillStyle = ink
  c.font = '800 108px ' + face
  let label = song.name
  while (c.measureText(label).width > 1090 && Array.from(label).length > 3)
    label = Array.from(label).slice(0, -2).join('') + '…'
  c.fillText(label, 78, 1809)
  c.font = '500 33px ' + mono
  if (bars) {
    const size = 1080 / bars
    song.arrangement!.forEach((section, i) => {
      const x = 83 + size * i
      c.fillStyle = '#d5d3cf'
      c.fillRect(x, 1852, size - 7, 30)
      c.fillStyle = ink
      c.fillRect(x, 1852, (size - 7) * (1 - section.morph / 100), 30)
      c.fillStyle = '#fc4c1a'
      c.fillRect(x + (size - 7) * (1 - section.morph / 100), 1852, ((size - 7) * section.morph) / 100, 30)
    })
    c.fillStyle = ink
  } else
    c.fillText(
      'A ' + (100 - song.morph) + '%   /   B ' + song.morph + '%      SWING ' + song.swing + '%',
      83,
      1883,
    )
  c.font = '700 36px ' + face
  c.fillText('Scan to play and remix', 82, 1952)
  c.imageSmoothingEnabled = false
  c.drawImage(qr, 1240, 1664, 280, 280)
  const blob = await new Promise<Blob>((resolve, reject) =>
    paper.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG unavailable'))), 'image/png'),
  )
  return URL.createObjectURL(blob)
}
