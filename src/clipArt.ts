import { colors } from './radial.ts'
import { clipPosition, type ClipScore, type ClipSettings, type ClipMoment } from './clip.ts'
const tau = 2 * Math.PI
const paper = ['#e64524', '#f79716', '#127660', '#2762af', '#965bc4']
type C = CanvasRenderingContext2D
function circle(c: C, x: number, y: number, r: number, color: string | CanvasGradient) {
  c.beginPath()
  c.arc(x, y, r, 0, tau)
  c.fillStyle = color
  c.fill()
}
function arc(c: C, r: number, a: number, b: number, w: number, color: string | CanvasGradient) {
  c.beginPath()
  c.arc(0, 0, r, a, b)
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke()
}
function orbit(c: C, frame: ClipMoment) {
  const { phase, energy, pattern } = frame
  c.save()
  c.rotate(-tau / 4)
  const shade = c.createRadialGradient(0, 0, 40, 0, 0, 404)
  shade.addColorStop(0, '#26262b')
  shade.addColorStop(0.9, '#17171b')
  shade.addColorStop(1, '#111113')
  circle(c, 0, 0, 403, shade)
  for (let i = 0; i < 80; i++) {
    const major = i % 5 === 0
    arc(
      c,
      major ? 389 : 393,
      (i * tau) / 80,
      (i * tau) / 80 + (major ? 0.008 : 0.004),
      major ? 21 : 8,
      major ? '#d1cfc7' : '#717174',
    )
  }
  const needle = phase * tau
  const sheen = c.createConicGradient(needle, 0, 0)
  sheen.addColorStop(0, '#ffffff00')
  sheen.addColorStop(0.73, '#ffffff00')
  sheen.addColorStop(1, '#ffffff28')
  circle(c, 0, 0, 378, sheen)
  for (let v = 0; v < 5; v++) {
    const r = 348 - v * 56
    const color = colors[v]
    for (let i = -1; i <= 1; i++) arc(c, r + i * 13, 0, tau, 1.3, '#ffffff29')
    for (let i = 0; i < 16; i++) {
      const hit = pattern[i].hits.find((h) => h.voice === v)
      const a = (tau * i) / 16
      if (!hit) {
        circle(c, r * Math.cos(a), r * Math.sin(a), 4, '#57565c')
        continue
      }
      const start = a - 0.065,
        end = a + 0.19
      const age = (needle - a + tau) % tau
      const live = Math.exp(-age * 3.2)
      const width = 17 + 15 * hit.velocity + 13 * live
      const radius = r + 3 * live
      c.lineCap = 'round'
      c.globalAlpha = 0.72 + 0.28 * hit.velocity
      arc(c, radius, start, end, width, color)
      c.globalAlpha = 1
      circle(c, radius * Math.cos(a), radius * Math.sin(a), 4 + 3 * live, '#17181b')
      if (live > 0.04) {
        c.globalAlpha = live
        arc(c, radius, start, end, width * 0.34, '#ffffff')
        c.globalAlpha = 1
      }
      c.lineCap = 'butt'
    }
  }
  c.rotate(needle)
  c.fillStyle = '#fffbec'
  c.fillRect(78, -2, 299, 4)
  circle(c, 375, 0, 8, '#fffaec')
  const vinyl = c.createConicGradient(phase * tau, 0, 0)
  ;[
    '#82818a',
    '#fffcf5',
    '#919092',
    '#494951',
    '#ebe9e8',
    '#52535b',
    '#a29f9c',
    '#fffcf6',
    '#82818a',
  ].forEach((col, i) => vinyl.addColorStop(i / 8, col))
  circle(c, 0, 0, 85, vinyl)
  circle(c, 0, 0, 57 + 9 * energy[0], '#18191b')
  circle(c, 0, 0, 13 + 2 * energy[0], '#fff9ee')
  circle(c, 46, 0, 6, colors[0])
  c.restore()
}

// У лепестка свой угол на каждый шаг. Удары пяти голосов дают отпечатки
// разных размеров, а высота мелодии меняет длину цветного штриха.
function bloom(c: C, frame: ClipMoment) {
  const { phase, energy, pattern } = frame
  c.save()
  c.globalCompositeOperation = 'multiply'
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * tau - tau / 4
    const { hits } = pattern[i]
    c.save()
    c.rotate(a)
    for (const hit of hits) {
      const v = hit.voice
      const attack = Math.exp(-((phase - i / 16 + 1) % 1) * 22) * Math.sqrt(hit.velocity)
      const reach = 299 - v * 33 + 34 * hit.velocity + attack * 46 + (v > 2 ? (hit.note % 12) * 4 : 0)
      const breadth = 42 + 11 * hit.velocity + 9 * energy[v]
      c.save()
      c.rotate((v - 2) * 0.074 + 0.15 * Math.sin(tau * phase + v * 0.47))
      c.fillStyle = paper[v]
      c.globalAlpha = 0.68 + 0.25 * attack
      c.beginPath()
      c.ellipse(reach / 2 + 13, 0, reach / 2, breadth, 0.12 * Math.sin(a + v + phase * tau), 0, tau)
      c.fill()
      c.restore()
    }
    c.restore()
  }
  c.restore()
  for (let n = 0; n < 16; n++) {
    const a = (n / 16) * tau - tau / 4
    circle(c, 394 * Math.cos(a), 394 * Math.sin(a), n === frame.step ? 9 : 3, '#332831')
  }
  circle(c, 0, 0, 40 + 13 * energy[0], '#f4eedf')
  circle(c, 0, 0, 11, '#181413')
}

// Из синтезированной дорожки берём короткий фрагмент на точном времени
// кадра. За счёт заворота первый и последний кадры читают соседние отсчёты.
function echo(c: C, frame: ClipMoment, pcm?: AudioBuffer) {
  const { phase, energy, tones } = frame
  const data = pcm?.getChannelData(0)
  const cursor = Math.round(frame.t * (pcm?.sampleRate || 0))
  c.save()
  c.lineJoin = 'round'
  c.scale(1.05, 1)
  for (let j = 0; j < 55; j++) {
    const voice = 4 - Math.floor(j / 11)
    const bass = energy[voice]
    const z = j / 55
    c.beginPath()
    for (let n = 0; n <= 120; n++) {
      const x = n / 120
      const s = data ? data[(cursor + n * 6 + data.length - 360) % data.length] : 0
      const envelope = Math.pow(Math.sin(Math.PI * x), 2)
      const wave = Math.sin(tau * (x * (2 + voice * 0.24) - phase + z * 0.91)) * 67
      const peaks = Math.cos(tau * (x * 4 + z * 0.47 + phase * 2)) * 23
      const pitch = tones[voice] % 12
      const y =
        -210 + z * 533 - envelope * (111 + wave + peaks + bass * (50 + pitch * 4) + s * (12 + bass * 43))
      c.lineTo((x - 0.5) * 724, Math.max(-402, y))
    }
    c.strokeStyle = colors[voice]
    c.lineWidth = 3.8 + bass * 2.7
    c.stroke()
    c.lineTo(362, 470)
    c.lineTo(-362, 470)
    c.fillStyle = '#13152b'
    c.fill()
  }
  c.restore()
}

function caption(
  c: C,
  str: string,
  size: number,
  x: number,
  y: number,
  max: number,
  mono = false,
  right = false,
) {
  const setFont = () => {
    c.font = mono
      ? '500 ' + size + 'px "IBM Plex Mono",monospace'
      : '800 ' + size + 'px "Manrope Variable",sans-serif'
    c.letterSpacing = mono ? '.8px' : -size * 0.045 + 'px'
  }
  setFont()
  const width = c.measureText(str).width
  if (width > max) {
    size = Math.max(26, (size * max) / width)
    setFont()
  }
  c.textAlign = right ? 'right' : 'left'
  c.fillText(str, x, y, max)
}

export function paintClip(c: C, score: ClipScore, settings: ClipSettings, t: number, pcm?: AudioBuffer) {
  const { width, height } = c.canvas
  const { style, title, artist } = settings
  const unit = Math.min(width, height) / 1080
  const w = width / unit,
    h = height / unit,
    wide = w > h,
    tall = h > w
  const light = style === 'bloom'
  const frame = clipPosition(score, t)
  const bg = light ? '#f4eedf' : style === 'echo' ? '#13152b' : '#101012'
  const ink = light ? '#23211e' : '#f8f6f0'
  c.save()
  c.scale(unit, unit)
  c.fillStyle = bg
  c.fillRect(0, 0, w, h)
  c.save()
  c.translate(wide ? w - 555 : 540, wide ? h / 2 : tall ? h * 0.47 : artist ? 453 : 484)
  const scale = wide ? 1.14 : tall ? 1.17 : artist ? 0.805 : 0.866
  c.scale(scale, scale)
  if (style === 'orbit') orbit(c, frame)
  else if (style === 'bloom') bloom(c, frame)
  else echo(c, frame, pcm)
  c.restore()
  const x = 65
  const y = tall ? 144 : 82
  const end = wide ? 792 : w - x
  const palette = light ? paper : colors
  for (let i = 0; i < 5; i++) {
    const amp = [24, 43, 59, 39, 23][i] + frame.energy[i] * 16
    c.fillStyle = palette[i]
    c.beginPath()
    c.roundRect(x + 14 * i, y - 10 - amp / 2, 9, amp, 5)
    c.fill()
  }
  c.fillStyle = ink
  caption(c, 'Pulsefold', 37, x + 88, y + 3, 315)
  caption(c, score.bpm + ' BPM', 27, end, y, 180, true, true)
  const base = wide ? 550 : tall ? h - 357 : 922
  if (artist) {
    c.fillStyle = light ? '#624f41' : '#d0cfc8'
    caption(c, artist, wide ? 48 : tall ? 49 : 32, x, base - (wide ? 145 : tall ? 120 : 83), end - x)
  }
  c.fillStyle = ink
  caption(c, title.trim() || 'Pulsefold', wide ? 126 : tall ? 106 : 76, x, base, end - x)
  const row = wide ? h - 108 : tall ? h - 180 : h - 82
  const len = end - x - 160
  const columns = 16 * score.bars
  const col = len / columns
  for (let i = 0; i < columns; i++) {
    const cell = score.cells[i]
    const now = frame.bar * 16 + frame.step
    c.fillStyle = i === now ? palette[0] : i < now ? ink : ink + '4f'
    const high = cell.hits.reduce((acc, hit) => acc + hit.velocity, 0)
    const dy = 10 + Math.min(38, high * 17) + (i === now ? 18 : 0)
    c.fillRect(x + i * col, row - dy * 0.5, col * 0.68, dy)
  }
  c.fillStyle = ink
  caption(
    c,
    String(frame.bar + 1).padStart(2, '0') + ' / ' + String(score.bars).padStart(2, '0'),
    28,
    end,
    row + 9,
    145,
    true,
    true,
  )
  c.restore()
}
