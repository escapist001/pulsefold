import { useEffect, useRef, useMemo, type KeyboardEvent } from 'react'
import { ChevronDown, Minus, Plus } from 'lucide-react'
import type { Translate } from './Sequencer.tsx'
import type { Song } from './types.ts'
import { hitsAt } from './model.ts'
import { Cover } from './controls.tsx'
import type { Gesture } from './history.ts'

interface Props extends Gesture {
  song: Song
  t: Translate
  select: () => void
  tempo: (v: number) => void
  position: () => number
  playing: boolean
}
export function Display({ song, t, select, tempo, position, playing, begin, finish, cancel }: Props) {
  const wave = useRef<SVGSVGElement>(null)
  const move = useRef<{ x: number; y: number; bpm: number } | null>(null)
  const data = useMemo(() => {
    // Огибающая показывает распределение ударов по такту, включая слабые доли.
    // Её не нужно заново синтезировать каждый раз, когда двигается фейдер.
    const attacks = Array.from({ length: 16 }, (_, i) => hitsAt(song, i))
    return Array.from({ length: 128 }, (_, x) => {
      let height = 0
      for (let j = 0; j < 3; j++) {
        const i = Math.floor(x / 8)
        for (const hit of attacks[(i + 16 - j) % 16]) {
          const age = (x % 8) + j * 8
          const env = hit.velocity * Math.exp(-age / [4.1, 3, 1.3, 6, 5][hit.voice])
          height += env * (0.35 + 0.65 * Math.abs(Math.sin(x * 11.8 + hit.note * 2.7)))
        }
      }
      return Math.min(1, 0.06 + height * 0.82) * 13
    })
  }, [song])
  useEffect(() => {
    let frame = 0
    function tick() {
      const step = position()
      wave.current?.style.setProperty('--pos', (step < 0 ? 100 : (step / 16) * 100) + '%')
      if (playing) frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [position, playing])
  function adjust(v: number) {
    tempo(Math.min(180, Math.max(60, v)))
  }
  function keys(e: KeyboardEvent) {
    const values: Record<string, number> = {
      ArrowUp: 1,
      ArrowRight: 1,
      ArrowDown: -1,
      ArrowLeft: -1,
      PageUp: 5,
      PageDown: -5,
      Home: -180,
      End: 180,
    }
    if (Object.hasOwn(values, e.key)) {
      e.preventDefault()
      adjust(song.bpm + values[e.key])
    }
  }
  const title = t('Tempo', 'Темп')
  return (
    <div className="display">
      <button
        className="preset-trigger"
        aria-label={t('Presets', 'Пресеты') + ' · ' + song.name}
        onClick={select}
      >
        <Cover index={song.preset} />
        <span className="readout">
          <span className="song-name">
            <strong dir="auto">{song.name}</strong>
            <ChevronDown size={18} />
          </span>
          <svg
            ref={wave}
            className="waveform"
            viewBox="0 0 384 28"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <defs>
              <linearGradient id="wave">
                <stop offset="0" stopColor="#ff673a" />
                <stop offset="1" stopColor="#ff9364" />
              </linearGradient>
            </defs>
            <g id="wave-bars">
              {data.map((v, i) => (
                <rect key={i} x={i * 3} y={14 - v} width="2.1" height={v * 2} rx="1" />
              ))}
            </g>
            <use href="#wave-bars" fill="url(#wave)" />
          </svg>
        </span>
      </button>
      <div className="tempo">
        <button aria-label={title + ' −1'} onClick={() => adjust(song.bpm - 1)} disabled={song.bpm === 60}>
          <Minus />
        </button>
        <div
          role="slider"
          aria-label={title}
          aria-valuenow={song.bpm}
          aria-valuemin={60}
          aria-valuemax={180}
          tabIndex={0}
          onKeyDown={keys}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.currentTarget.setPointerCapture(e.pointerId)
            move.current = { x: e.clientX, y: e.clientY, bpm: song.bpm }
            begin()
          }}
          onPointerMove={(e) => {
            const p = move.current
            if (p) adjust(p.bpm + Math.round((p.y - e.clientY + e.clientX - p.x) / 2))
          }}
          onPointerUp={() => {
            move.current = null
            finish()
          }}
          onLostPointerCapture={() => {
            if (move.current) {
              move.current = null
              cancel()
            }
          }}
        >
          <strong>{song.bpm}</strong>BPM
        </div>
        <button aria-label={title + ' +1'} onClick={() => adjust(song.bpm + 1)} disabled={song.bpm === 180}>
          <Plus />
        </button>
      </div>
    </div>
  )
}
