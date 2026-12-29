import { steps, voices, type Bank, type Hit, type Section, type Song, type Track } from './types.ts'

// Разделяем доли пробелами, чтобы ритм можно было прочесть прямо в партитуре.
function pattern(score: string) {
  const ticks = score.replaceAll(' ', '')
  if (ticks.length !== steps || /[^.xX]/.test(ticks)) throw new Error('Invalid score')
  return Array.from(ticks, (tick) => '.xX'.indexOf(tick))
}

function track(volume: number, a: string, b: string): Track {
  return { a: pattern(a), b: pattern(b), volume, muted: false, solo: false, locked: false }
}

export const presets: Song[] = [
  {
    name: 'Solar Drift',
    preset: 0,
    bpm: 112,
    swing: 14,
    morph: 0,
    root: 2,
    tracks: [
      track(90, 'X... x... X... x...', 'X... ..x. X..x ..x.'),
      track(70, '.... X... .... X...', '.... X..x .... X.x.'),
      track(52, '..X. ..X. ..X. ..Xx', 'x.X. .xX. x.Xx ..X.'),
      track(77, 'X..x ..x. .x.. ..x.', 'X... ..x. X.x. .x..'),
      track(62, '..x. .X.. ..x. .X.x', '...x ...X ..x. X..x'),
    ],
  },
  {
    name: 'Glass Harbor',
    preset: 1,
    bpm: 86,
    swing: 50,
    morph: 0,
    root: 5,
    tracks: [
      track(94, 'X... ...x ..X. ....', 'X..x ...x X... ..x.'),
      track(67, '.... X... .... X..x', '.... X... .x.. X...'),
      track(54, 'X.x. x.xx X.x. x.x.', 'X..x x.x. X.xx .x.x'),
      track(78, 'X... ...x ..X. .x..', 'X..x .... X... ..xx'),
      track(60, '.x.. ..X. .x.. ..X.', 'X..x ..X. ...x .X.x'),
    ],
  },
  {
    name: 'Velvet Transit',
    preset: 2,
    bpm: 128,
    swing: 6,
    morph: 0,
    root: 8,
    tracks: [
      track(92, 'X... X... X... X...', 'X... X..x X... X.x.'),
      track(66, '.... X... .... X.x.', '.... X..x ..x. X..x'),
      track(52, 'x.Xx x.X. x.Xx x.X.', '..X. .xXx x.X. .xXX'),
      track(72, '..X. ..X. ..X. ..Xx', '.xX. ..X. .xX. ..X.'),
      track(57, 'X... ..x. .X.. x..x', '...x X..x .X.. x.X.'),
    ],
  },
  {
    name: 'Lunar Steps',
    preset: 3,
    bpm: 144,
    swing: 10,
    morph: 0,
    root: 0,
    tracks: [
      track(90, 'X... ..x. ...X ...x', 'X..x ..x. ..X. .x..'),
      track(78, '.... .... X... ...x', '.... x... X... ..xx'),
      track(48, 'X.xx x.x. X.xx x.xx', 'X.x. X.xx X.x. xxxX'),
      track(79, 'X... ..x. ...X ..x.', 'X... .x.x ..X. .x..'),
      track(64, '.... X..x ..X. x...', '..X. ..x. X... x.x.'),
    ],
  },
  {
    name: 'Copper Bloom',
    preset: 4,
    bpm: 102,
    swing: 32,
    morph: 0,
    root: 9,
    tracks: [
      track(90, 'X..x ..X. ..x. X...', 'X... .x.. X..x ..X.'),
      track(68, '.... X... .x.. X...', '...x X... ..x. X.xx'),
      track(52, '.x.X ..x. .x.X ..x.', 'X..x .xX. X..x .xX.'),
      track(78, 'X..x ..X. ...x .X..', 'X... .x.. X..x ..X.'),
      track(60, '..X. x..x .X.. x..x', '.x.. ..X. x..x .X..'),
    ],
  },
  {
    name: 'Tidal Echo',
    preset: 5,
    bpm: 74,
    swing: 22,
    morph: 0,
    root: 7,
    tracks: [
      track(88, 'X... .... ..x. ....', 'X... ..x. X... ...x'),
      track(60, '.... x... .... x...', '.... x..x .... X.x.'),
      track(44, '..x. ...x ..x. ...x', 'x.x. x.xx x.x. .xx.'),
      track(76, 'X... ..x. X... ..x.', 'X... ...x .X.. .x..'),
      track(69, 'X..x .x.. ..X. .x..', '..X. ..x. X..x ..X.'),
    ],
  },
]

const barCounts = [2, 4, 8, 16]
const allVoices = (1 << voices.length) - 1

export function arrangedBars(song: Song): number {
  const count = song.arrangement?.length ?? 0
  return song.arranged && barCounts.includes(count) ? count : 0
}

export function atBar(song: Song, bar: number): Song {
  const count = arrangedBars(song)
  if (!count || !Number.isSafeInteger(bar)) return song
  const { morph, mask } = song.arrangement![((bar % count) + count) % count]!
  if (mask === allVoices && morph === song.morph) return song
  // Маска может лишь заглушить дорожку. Оставляем solo даже у заглушённой
  // партии, иначе в паузе вместо тишины внезапно заиграют остальные голоса.
  const tracks =
    mask === allVoices
      ? song.tracks
      : song.tracks.map((lane, i) => (lane.muted || mask & (1 << i) ? lane : { ...lane, muted: true }))
  return { ...song, morph, tracks }
}

const dynamics = [0, 0.72, 1]

export function velocityAt(track: Track, step: number, morph: number): number {
  const a = dynamics[track.a[step]!]!
  const b = dynamics[track.b[step]!]!
  return a + (b - a) * (morph / 100)
}

// Цифра задаёт ступень минорной пентатоники, включая ноты для пустых ячеек.
// При рисовании и смене банка высота голоса на данном шаге остаётся прежней.
export const degrees = [0, 3, 5, 7, 10, 12] as const
const phrases = [
  ['0000 0030 4400 0031', '3301 2302 4432 0102'],
  ['0003 0144 2212 0003', '1413 3322 1012 3243'],
  ['0000 0033 4444 0321', '5433 1021 2354 3421'],
  ['0000 0133 0044 3210', '3201 5432 1301 2432'],
  ['0003 0112 3334 2013', '1243 5103 2413 5021'],
  ['0000 0033 4444 3321', '5034 2354 3132 1013'],
].map((pair) => pair.map((row) => Array.from(row.replaceAll(' ', ''), (digit) => degrees[Number(digit)]!)))

const drums = [36, 38, 42]

export function phrase(song: Song, voice: number) {
  return song.tracks[voice]!.pitches ?? phrases[song.preset]![voice - 3]!
}

export function editPitch(
  song: Song,
  voice: number,
  bank: Bank,
  step: number,
  interval: number,
  accent = false,
): Song {
  if (
    (voice !== 3 && voice !== 4) ||
    song.tracks[voice]!.locked ||
    !Number.isInteger(step) ||
    step < 0 ||
    step >= steps ||
    !degrees.some((n) => n === interval)
  )
    return song
  const lane = song.tracks[voice]!
  const pitches = phrase(song, voice).slice()
  const notes = lane[bank].slice()
  const previous = notes[step]!
  const same = pitches[step] === interval
  notes[step] = accent ? (same && previous === 2 ? 1 : 2) : same && previous ? 0 : previous || 1
  pitches[step] = interval
  const next: Track = { ...lane, [bank]: notes, pitches }
  if (pitches.every((n, i) => n === phrases[song.preset]![voice - 3]![i])) delete next.pitches
  return { ...song, tracks: song.tracks.map((t, i) => (i === voice ? next : t)) }
}

export function hitsAt(song: Song, step: number): Hit[] {
  const solo = song.tracks.some((t) => t.solo)
  const hits: Hit[] = []
  song.tracks.forEach((lane, voice) => {
    if (lane.muted || (solo && !lane.solo)) return
    const velocity = velocityAt(lane, step, song.morph) * (lane.volume / 100)
    if (velocity <= 0) return
    const note = drums[voice] ?? (voice === 3 ? 36 : 60) + song.root + phrase(song, voice)[step]!
    hits.push({ voice, step, velocity, note })
  })
  return hits
}

// Каждая пара длится ровно восьмую. Даже максимальный свинг не удлиняет такт.
export function stepSeconds(song: Song, step: number): number {
  return (15 / song.bpm) * (1 + ((step % 2 === 0 ? 1 : -1) * song.swing) / 200)
}

export function mutate(song: Song, bank: Bank, seed: number): Song {
  // Донорами служат готовые партии того же инструмента, поэтому сбивки
  // малого барабана не превращаются в очередь бас-бочки.
  function pick(count: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor((seed / 2 ** 32) * count)
  }

  const next = structuredClone(song)
  next.tracks.forEach((lane, voice) => {
    if (lane.locked) return
    const current = lane[bank]
    const donors = presets
      .flatMap((p) => [p.tracks[voice]!.a, p.tracks[voice]!.b])
      .filter((row) => row.some((value, i) => value !== current[i]))
    const donor = donors[pick(donors.length)]!
    // Меняем одну или две соседние доли, сохраняя большую часть рисунка.
    const width = pick(2) === 0 ? 4 : 8
    const start = pick(steps / width) * width
    const fragment = current.slice()
    fragment.splice(start, width, ...donor.slice(start, start + width))
    lane[bank] =
      fragment.some(Boolean) && fragment.some((v, i) => v !== current[i]) ? fragment : donor.slice()
  })
  return next
}

// Формат ссылки v1. Семь байтов заголовка, затем по десять байтов на голос
// (громкость, флаги, два банка по четыре байта) и название в UTF-8.
// В v2 после названия добавляем длину с режимом и по два байта на такт.
// Старые ссылки и сохранённые ритмы без аранжировки остаются побайтно прежними.
const headerLength = 7
const trackLength = 10
const fixedLength = headerLength + trackLength * voices.length
const maxName = 48
const maxBytes = fixedLength + maxName * 4 + 1 + 2 * Math.max(...barCounts) + 17

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

export function encodeSong(song: Song): string {
  const name = new TextEncoder().encode(song.name)
  const sections = song.arrangement
  if (sections && !barCounts.includes(sections.length)) throw new RangeError('Invalid arrangement length')
  // В v3 перед аранжировкой храним маску двух тембров и по 8 байт на изменённую партию.
  const pitchMask = Number(!!song.tracks[3]?.pitches) + 2 * Number(!!song.tracks[4]?.pitches)
  const extra = pitchMask === 3 ? 17 : pitchMask ? 9 : 0
  const bytes = new Uint8Array(fixedLength + name.length + extra + (sections ? 1 + 2 * sections.length : 0))
  bytes.set([
    pitchMask ? 3 : sections ? 2 : 1,
    song.preset,
    song.bpm,
    song.swing,
    song.morph,
    song.root,
    name.length,
  ])
  let at = headerLength
  for (const lane of song.tracks) {
    bytes[at++] = lane.volume
    bytes[at++] = Number(lane.muted) + 2 * Number(lane.solo) + 4 * Number(lane.locked)
    for (const row of [lane.a, lane.b]) {
      for (let i = 0; i < steps; i += 4) {
        bytes[at++] = row[i]! | (row[i + 1]! << 2) | (row[i + 2]! << 4) | (row[i + 3]! << 6)
      }
    }
  }
  bytes.set(name, fixedLength)
  at = fixedLength + name.length
  if (pitchMask) {
    bytes[at++] = pitchMask
    for (const voice of [3, 4]) {
      const pitches = song.tracks[voice]!.pitches
      if (!pitches) continue
      if (pitches.length !== steps || Array.from(pitches).some((p) => !degrees.some((d) => d === p)))
        throw new RangeError('Invalid pitch')
      for (let i = 0; i < steps; i += 2) bytes[at++] = pitches[i]! | (pitches[i + 1]! << 4)
    }
  }
  if (sections) {
    // Два старших бита различают три состояния поля arranged.
    const mode = song.arranged === undefined ? 0 : song.arranged ? 2 : 1
    bytes[at++] = (mode << 6) | sections.length
    for (const { morph, mask } of sections) {
      if (
        !Number.isInteger(morph) ||
        morph < 0 ||
        morph > 100 ||
        !Number.isInteger(mask) ||
        mask < 0 ||
        mask > allVoices
      )
        throw new RangeError('Invalid arrangement section')
      bytes[at++] = morph
      bytes[at++] = mask
    }
  }
  return base64url(bytes)
}

export function decodeSong(value: string): Song | null {
  // Ограничиваем объём до распаковки. Повторное кодирование отсекает
  // лишние биты последнего символа у нестандартных вариантов base64.
  if (
    typeof value !== 'string' ||
    value.length > Math.ceil((maxBytes * 4) / 3) ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  )
    return null
  try {
    const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/'))
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0))
    if (bytes.length < fixedLength || base64url(bytes) !== value) return null
    const version = bytes[0]
    if (version !== 1 && version !== 2 && version !== 3) return null
    const preset = bytes[1]!,
      bpm = bytes[2]!,
      swing = bytes[3]!,
      morph = bytes[4]!,
      root = bytes[5]!
    if (preset >= presets.length || bpm < 60 || bpm > 180 || swing > 60 || morph > 100 || root > 11)
      return null
    const nameEnd = fixedLength + bytes[6]!
    if (version === 1 ? bytes.length !== nameEnd : bytes.length <= nameEnd) return null
    const name = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(
      bytes.subarray(fixedLength, nameEnd),
    )
    if (
      !name.trim() ||
      Array.from(name).length > maxName ||
      /[\p{Cc}<>\u202a-\u202e\u2066-\u2069]/u.test(name)
    )
      return null

    const tracks: Track[] = []
    let at = headerLength
    for (let voice = 0; voice < voices.length; voice++) {
      const volume = bytes[at++]!,
        flags = bytes[at++]!
      if (volume > 100 || flags > 7) return null
      function unpack() {
        const row: number[] = []
        for (let i = 0; i < steps; i += 4) {
          const packed = bytes[at++]!
          for (let shift = 0; shift < 8; shift += 2) row.push((packed >> shift) & 3)
        }
        return row
      }
      const a = unpack(),
        b = unpack()
      if (a.includes(3) || b.includes(3)) return null
      tracks.push({ a, b, volume, muted: !!(flags & 1), solo: !!(flags & 2), locked: !!(flags & 4) })
    }
    const song: Song = { name, preset, bpm, swing, morph, root, tracks }
    at = nameEnd
    if (version === 3) {
      const mask = bytes[at++]!
      if (mask < 1 || mask > 3) return null
      for (const voice of [3, 4]) {
        if (!(mask & (1 << (voice - 3)))) continue
        if (at + 8 > bytes.length) return null
        const pitches: number[] = []
        for (let i = 0; i < steps; i += 2) {
          const pair = bytes[at++]!
          pitches.push(pair & 15, pair >> 4)
        }
        if (pitches.some((p) => !degrees.some((d) => d === p))) return null
        tracks[voice]!.pitches = pitches
      }
    }
    if (version === 2 || at < bytes.length) {
      const count = bytes[at]! & 63
      const mode = bytes[at]! >> 6
      if (mode === 3 || !barCounts.includes(count) || bytes.length !== at + 1 + 2 * count) return null
      const arrangement: Section[] = []
      for (let i = at + 1; i < bytes.length; i += 2) {
        const morph = bytes[i]!,
          mask = bytes[i + 1]!
        if (morph > 100 || mask > allVoices) return null
        arrangement.push({ morph, mask })
      }
      song.arrangement = arrangement
      if (mode) song.arranged = mode === 2
    }
    return song
  } catch {
    // Браузер отвергает некорректные данные base64 и UTF-8.
    return null
  }
}
