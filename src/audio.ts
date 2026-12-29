import { arrangedBars, atBar, hitsAt, stepSeconds } from './model.ts'
import { steps, voices, type Hit, type Song } from './types.ts'

const tau = 2 * Math.PI
const durations = [0.54, 0.39, 0.16, 0.62, 0.96]
const headroom = 4
const saturate = (x: number) => 0.98 * Math.tanh(x)
const pitch = (note: number) => 440 * 2 ** ((note - 69) / 12)

// Одно зерно на тембр. Повторный рендер и прослушивание используют одну и ту же атаку.
function synth(voice: number, note: number, rate: number): Float32Array {
  const pcm = new Float32Array(Math.ceil(durations[voice]! * rate))
  const omega = tau * pitch(note)
  let seed = 1279 + 977 * voice
  let low = 0
  const filter = 1 - Math.exp((-tau * (voice === 2 ? 5700 : 1250)) / rate)
  const metal = [5713, 7289, 9467, 11119].filter((hz) => hz < rate * 0.45)

  for (let i = 0; i < pcm.length; i++) {
    const t = i / rate
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    const noise = seed / 2147483648
    low += filter * (noise - low)
    const high = noise - low

    let value = 0
    switch (voice) {
      case 0: {
        // Интеграл падающей частоты оставляет плотный основной тон после короткого щелчка.
        const phase = tau * (49 * t + 1.53 * (1 - Math.exp(-46 * t)) + 0.45 * (1 - Math.exp(-330 * t)))
        const drum = Math.sin(phase) + 0.14 * Math.sin(2 * phase) * Math.exp(-28 * t)
        value = Math.tanh(1.86 * drum * Math.exp(-10.8 * t)) + high * 0.19 * Math.exp(-490 * t)
        break
      }
      case 1: {
        const body = Math.sin(tau * (183 * t + 0.81 * (1 - Math.exp(-95 * t))))
        const wires =
          0.57 * Math.exp(-15 * t) +
          (t > 0.009 ? 0.31 * Math.exp(-75 * (t - 0.009)) : 0) +
          (t > 0.021 ? 0.29 * Math.exp(-57 * (t - 0.021)) : 0)
        value = Math.tanh(
          0.94 * body * Math.exp(-28 * t) + 0.37 * Math.sin(tau * 328 * t) * Math.exp(-43 * t) + high * wires,
        )
        break
      }
      case 2: {
        let shimmer = 0
        for (const hz of metal) shimmer += Math.sin(tau * hz * t)
        value = (0.44 * high + 0.055 * shimmer) * (Math.exp(-37 * t) + 0.32 * Math.exp(-183 * t))
        break
      }
      case 3: {
        const phase = omega * t + 0.19 * (1 - Math.exp(-115 * t))
        const shoulders = 0.36 * Math.sin(2 * phase) + 0.19 * Math.sin(3 * phase)
        const sub = Math.sin(phase) + shoulders * Math.exp(-18 * t)
        value = 0.67 * Math.tanh(1.66 * sub * Math.exp(-7.8 * t)) * (1 - Math.exp(-330 * t))
        break
      }
      case 4: {
        // Неравномерные обертоны быстро гаснут, оставляя мягкую щипковую ноту.
        const phase = omega * t
        const tine = Math.sin(phase + 1.55 * Math.exp(-12 * t) * Math.sin(2.003 * phase))
        value =
          (0.59 * tine + 0.2 * Math.sin(1.003 * phase) + 0.13 * Math.sin(3.987 * phase) * Math.exp(-13 * t)) *
          Math.exp(-5.65 * t)
        break
      }
    }
    const attack = voice < 3 ? 0.00055 : 0.003
    const envelope = Math.min(1, t / attack, (pcm.length - 1 - i) / (rate * 0.012))
    pcm[i] = value * envelope
  }
  return pcm
}

type Tap = [delay: number, pan: number, level: number]

function taps(voice: number, bpm: number): Tap[] {
  const dotted = 45 / bpm
  switch (voice) {
    case 1:
      return [
        [0, -0.07, 1],
        [0.019, 0.72, 0.105],
        [0.037, -0.69, 0.065],
      ]
    case 2:
      return [
        [0, 0.29, 1],
        [0.014, -0.63, 0.13],
      ]
    case 4:
      return [
        [0, -0.16, 1],
        [0.017, 0.71, 0.25],
        [0.044, -0.65, 0.13],
        [dotted, 0.75, 0.27],
        [2 * dotted, -0.65, 0.12],
        [3 * dotted, 0.49, 0.055],
      ]
    default:
      return [[0, 0, 1]]
  }
}

function soundKey({ voice, note }: Hit) {
  return voice * 128 + note
}

type Stereo = [Float32Array, Float32Array]

export function renderLoop(song: Song, bars: number, sampleRate: number): Stereo {
  if (
    !Number.isInteger(bars) ||
    bars < 1 ||
    bars > 16 ||
    !Number.isInteger(sampleRate) ||
    sampleRate < 8000 ||
    sampleRate > 192000
  ) {
    throw new RangeError('Invalid loop length or sample rate')
  }
  const barSeconds = 240 / song.bpm
  const frames = Math.round(barSeconds * bars * sampleRate)
  const left = new Float32Array(frames)
  const right = new Float32Array(frames)
  const sounds = new Map<number, Float32Array>()

  for (let bar = 0; bar < bars; bar++) {
    const section = atBar(song, bar)
    let time = bar * barSeconds
    for (let step = 0; step < steps; step++) {
      for (const hit of hitsAt(section, step)) {
        const key = soundKey(hit)
        const wave = sounds.get(key) ?? synth(hit.voice, hit.note, sampleRate)
        sounds.set(key, wave)
        for (const [delay, pan, level] of taps(hit.voice, song.bpm)) {
          // Закон панорамирования совпадает с монофоническим входом StereoPannerNode.
          const gain = Math.SQRT2 * level * hit.velocity
          const angle = ((pan + 1) * Math.PI) / 4
          const l = gain * Math.cos(angle)
          const r = gain * Math.sin(angle)
          // Эхо может пережить такт. Заворачиваем даже несколько полных оборотов.
          let at = Math.round((time + delay) * sampleRate) % frames
          for (let i = 0; i < wave.length; i++) {
            left[at] = left[at]! + wave[i]! * l
            right[at] = right[at]! + wave[i]! * r
            if (++at === frames) at = 0
          }
        }
      }
      time += stepSeconds(song, step)
    }
  }
  for (let i = 0; i < frames; i++) {
    left[i] = saturate(left[i]!)
    right[i] = saturate(right[i]!)
  }
  return [left, right]
}

interface Output {
  context: AudioContext
  bus: WaveShaperNode
  master: GainNode
}

type Playing = {
  source: AudioBufferSourceNode
  gain: GainNode
  voice: number | null
  onset: number
  at: number
  volume: number
  gainPerUnit: number
}
type Tick = { at: number; bar: number; step: number; duration: number }

export class Engine {
  private readonly readSong: () => Song
  private output?: Output
  private level = 0.8
  private buffers = new Map<number, AudioBuffer>()
  private playing = new Set<Playing>()
  private monitored = new Map<number, number>()
  private generation = 0
  private timer: ReturnType<typeof setInterval> | undefined
  private timeline: Tick[] = []
  private nextTime = 0
  private nextStep = 0
  private nextBar = 0

  constructor(readSong: () => Song) {
    this.readSong = readSong
  }

  private async unlock(): Promise<Output> {
    if (!this.output) {
      const context = new AudioContext({ latencyHint: 'interactive' })
      const master = context.createGain()
      master.gain.value = this.level
      master.connect(context.destination)
      const bus = context.createWaveShaper()
      // У WaveShaper вход ограничен ±1. Оставляем запас для наложения голосов до сатурации.
      const curve = new Float32Array(4097)
      for (let i = 0; i < curve.length; i++) curve[i] = saturate(headroom * (i / 2048 - 1))
      bus.curve = curve
      bus.connect(master)
      this.output = { context, bus, master }
    }
    const output = this.output
    if (output.context.state !== 'running') await output.context.resume()
    return output
  }

  private buffer(hit: Hit, context: AudioContext) {
    const key = soundKey(hit)
    const cached = this.buffers.get(key)
    if (cached) return cached
    const wave = synth(hit.voice, hit.note, context.sampleRate)
    const buffer = context.createBuffer(1, wave.length, context.sampleRate)
    buffer.getChannelData(0).set(wave)
    this.buffers.set(key, buffer)
    return buffer
  }

  private schedule(hit: Hit, song: Song, at: number, output: Output, preview = false) {
    const { context, bus } = output
    const buffer = this.buffer(hit, context)
    const volume = song.tracks[hit.voice]!.volume
    for (const [delay, pan, level] of taps(hit.voice, song.bpm)) {
      const source = context.createBufferSource()
      source.buffer = buffer
      const gain = context.createGain()
      gain.gain.value = (Math.SQRT2 * level * hit.velocity) / headroom
      const panner = context.createStereoPanner()
      panner.pan.value = pan
      source.connect(gain).connect(panner).connect(bus)
      const layer: Playing = {
        source,
        gain,
        voice: preview ? null : hit.voice,
        onset: at,
        at: at + delay,
        volume,
        gainPerUnit: volume > 0 ? gain.gain.value / volume : 0,
      }
      this.playing.add(layer)
      source.onended = () => {
        source.disconnect()
        gain.disconnect()
        panner.disconnect()
        this.playing.delete(layer)
      }
      source.start(layer.at)
    }
  }

  private release(layer: Playing, now: number) {
    const { source, gain } = layer
    this.playing.delete(layer)
    if (layer.at >= now) {
      source.stop(now)
      return
    }
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + 0.009)
    source.stop(now + 0.01)
  }

  syncMix() {
    if (!this.output) return
    const now = this.output.context.currentTime
    const song = this.readSong()
    const solo = song.tracks.some((track) => track.solo)
    // Удары уже в очереди аудиокарты, включая дальнее эхо. Прослушивание
    // отдельного инструмента независимо от микшера секвенсора.
    for (const layer of this.playing) {
      if (layer.voice === null) continue
      const track = song.tracks[layer.voice]!
      if (track.muted || (solo && !track.solo) || track.volume === 0) {
        this.release(layer, now)
      } else if (track.volume !== layer.volume) {
        layer.volume = track.volume
        layer.gain.gain.setTargetAtTime(track.volume * layer.gainPerUnit, now, 0.008)
      }
    }
  }

  private pump(output: Output) {
    this.syncMix()
    const now = output.context.currentTime
    const song = this.readSong()
    const barSeconds = 240 / song.bpm
    const count = arrangedBars(song) || 1
    // После сна вкладки пропускаем целые обороты, затем просроченные удары.
    const skipped = Math.max(0, Math.floor((now - this.nextTime) / barSeconds))
    this.nextTime += skipped * barSeconds
    this.nextBar = (this.nextBar + skipped) % count
    while (this.nextTime < now + 0.1) {
      const duration = stepSeconds(song, this.nextStep)
      this.timeline.push({ at: this.nextTime, bar: this.nextBar, step: this.nextStep, duration })
      if (this.nextTime >= now - 0.012) {
        // Маска действует на атаки. Хвосты уже сыгранных нот доживают до конца, как в WAV.
        const section = atBar(song, this.nextBar)
        for (const hit of hitsAt(section, this.nextStep)) {
          if (this.monitored.get(hit.voice) !== this.nextTime) {
            this.schedule(hit, song, this.nextTime, output)
          }
        }
      }
      this.nextTime += duration
      this.nextStep = (this.nextStep + 1) % steps
      if (this.nextStep === 0) this.nextBar = (this.nextBar + 1) % count
    }
    // Bluetooth-выход может отставать от рендера на несколько шагов.
    while (this.timeline.length > 1 && this.timeline[1]!.at <= now - 1) this.timeline.shift()
  }

  async start() {
    this.stop()
    const token = this.generation
    const output = await this.unlock()
    if (token !== this.generation) return
    // При первом пуске отсчёт начинается после расчёта самого первого аккорда.
    for (const hit of hitsAt(atBar(this.readSong(), 0), 0)) this.buffer(hit, output.context)
    this.nextTime = output.context.currentTime + 0.02
    this.nextStep = 0
    this.nextBar = 0
    this.pump(output)
    this.timer = setInterval(() => this.pump(output), 22)
  }

  private cursor() {
    if (!this.output || !this.timeline.length) return
    const { context } = this.output
    const stamp = context.getOutputTimestamp?.()
    let now = context.currentTime
    if (context.state === 'running' && stamp?.performanceTime && stamp.contextTime !== undefined) {
      const audible = stamp.contextTime + (performance.now() - stamp.performanceTime) / 1000
      now = Math.max(now - 1, Math.min(now, audible))
    }
    let current = this.timeline[0]!
    for (const tick of this.timeline) {
      if (tick.at > now) break
      current = tick
    }
    return { current, now }
  }

  position(): number {
    const cursor = this.cursor()
    if (!cursor) return -1
    const { current, now } = cursor
    return current.step + Math.max(0, Math.min(0.999999, (now - current.at) / current.duration))
  }

  bar(): number {
    // В очереди уже может быть следующий такт, но подсветка должна идти за звуком.
    const count = arrangedBars(this.readSong())
    return count ? (this.cursor()?.current.bar ?? 0) % count : 0
  }

  overdub(voice: number, accent: boolean): number {
    const output = this.output
    if (!output || !this.timeline.length || !Number.isInteger(voice) || voice < 0 || voice >= voices.length)
      return -1
    if (this.nextTime < output.context.currentTime) this.pump(output)
    const { current, now } = this.cursor()!
    // Учитываем реальную длину шага вместе со свингом и сменой темпа.
    const ahead = now >= current.at + current.duration / 2
    const at = ahead ? current.at + current.duration : current.at
    const step = (current.step + Number(ahead)) % steps
    if (at >= now) {
      // Засчитываем ровно один проход. На следующем обороте играет уже записанная нота.
      if (at === this.nextTime) this.monitored.set(voice, at)
      const renderTime = output.context.currentTime
      for (const layer of this.playing) {
        if (layer.voice !== voice || layer.onset !== at) continue
        // Звук уже ушёл в буфер устройства, хотя до уха ещё не дошёл.
        if (at < renderTime) return step
        this.release(layer, renderTime)
      }
    }

    // Высота берётся из той же партитуры, что и при экспорте. Временная
    // копия позволяет слышать ввод при любом положении Morph, Mute и Solo.
    const song = this.readSong()
    const tracks = song.tracks.slice()
    const lane = tracks[voice]!
    const notes = lane.a.slice()
    notes[step] = accent ? 2 : 1
    tracks[voice] = { ...lane, a: notes, b: notes, muted: false, solo: true }
    const hit = hitsAt({ ...song, tracks }, step).find((hit) => hit.voice === voice)
    if (hit) {
      this.buffer(hit, output.context)
      this.schedule(hit, song, output.context.currentTime, output, true)
    }
    return step
  }

  setMaster(value: number) {
    if (!Number.isFinite(value)) return
    this.level = Math.max(0, Math.min(1, value))
    const out = this.output
    if (out) out.master.gain.setTargetAtTime(this.level, out.context.currentTime, 0.008)
  }

  async preview(voice: number, interval = 0) {
    if (!Number.isInteger(voice) || voice < 0 || voice >= voices.length) return
    const token = this.generation
    const output = await this.unlock()
    if (token !== this.generation) return
    const song = this.readSong()
    const note = [36, 38, 42, 36 + song.root + interval, 60 + song.root + interval][voice]!
    const velocity = song.tracks[voice]!.volume / 100
    const hit = { voice, note, velocity, step: 0 }
    this.buffer(hit, output.context)
    this.schedule(hit, song, output.context.currentTime, output, true)
  }

  stop() {
    ++this.generation
    clearInterval(this.timer)
    this.timer = undefined
    this.timeline.length = 0
    this.monitored.clear()
    const now = this.output?.context.currentTime ?? 0
    for (const layer of this.playing) this.release(layer, now)
  }

  async dispose() {
    this.stop()
    const output = this.output
    this.output = undefined
    this.buffers.clear()
    if (output && output.context.state !== 'closed') await output.context.close()
  }
}
