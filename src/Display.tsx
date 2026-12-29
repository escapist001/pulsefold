import { useEffect, useRef, useMemo, useState, type KeyboardEvent } from 'react'
import { ChevronDown, Minus, Plus, Pointer } from 'lucide-react'
import type { Translate } from './Sequencer.tsx'
import type { Song } from './types.ts'
import { hitsAt } from './model.ts'
import { Cover } from './controls.tsx'
import type { Gesture } from './history.ts'
import { Modal } from './dialogs.tsx'
import { readTempo, silent, tap } from './tempo.ts'
import './tempo.css'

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
  const [editing, edit] = useState(false)
  const slider = useRef<HTMLDivElement>(null)
  const move = useRef<{ id: number; x: number; y: number; bpm: number; dragged: boolean } | null>(null)
  const shortPress = useRef(false)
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
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault()
      if (!e.repeat) edit(true)
      return
    }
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
  const hint = t(
    'Drag to adjust. Click or press Enter to type or tap a tempo.',
    'Потяни, чтобы изменить темп. Нажми на число или Enter, чтобы ввести BPM или настучать ритм.',
  )
  return (
    <>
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
            ref={slider}
            role="slider"
            aria-label={title}
            aria-description={hint}
            aria-haspopup="dialog"
            title={hint}
            aria-valuenow={song.bpm}
            aria-valuemin={60}
            aria-valuemax={180}
            tabIndex={0}
            onKeyDown={keys}
            onPointerDown={(e) => {
              if (e.button !== 0 || move.current) return
              shortPress.current = false
              e.currentTarget.setPointerCapture(e.pointerId)
              move.current = { id: e.pointerId, x: e.clientX, y: e.clientY, bpm: song.bpm, dragged: false }
            }}
            onPointerMove={(e) => {
              const p = move.current
              if (!p || e.pointerId !== p.id) return
              if (!p.dragged) {
                if (Math.hypot(e.clientX - p.x, e.clientY - p.y) < 4) return
                p.dragged = true
                begin()
              }
              adjust(p.bpm + Math.round((p.y - e.clientY + e.clientX - p.x) / 2))
            }}
            onPointerUp={(e) => {
              const p = move.current
              if (!p || e.pointerId !== p.id) return
              shortPress.current = !p.dragged
              move.current = null
              if (p.dragged) finish()
            }}
            onLostPointerCapture={(e) => {
              if (move.current?.id === e.pointerId) {
                const { dragged } = move.current
                move.current = null
                if (dragged) cancel()
              }
            }}
            onClick={(e) => {
              if (!e.detail || shortPress.current) edit(true)
            }}
          >
            <strong>{song.bpm}</strong>
            <span className="tempo-hint">
              BPM <ChevronDown size={12} />
            </span>
          </div>
          <button aria-label={title + ' +1'} onClick={() => adjust(song.bpm + 1)} disabled={song.bpm === 180}>
            <Plus />
          </button>
        </div>
      </div>
      {editing && (
        <TempoEditor
          t={t}
          initial={song.bpm}
          close={(next) => {
            if (next !== undefined && next !== song.bpm) adjust(next)
            edit(false)
            requestAnimationFrame(() => slider.current?.focus({ preventScroll: true }))
          }}
        />
      )}
    </>
  )
}

function TempoEditor({
  initial,
  t,
  close,
}: {
  initial: number
  t: Translate
  close: (next?: number) => void
}) {
  const [value, setValue] = useState(String(initial))
  const [sequence, setSequence] = useState(silent)
  const field = useRef<HTMLInputElement>(null)
  const pad = useRef<HTMLButtonElement>(null)
  const bpm = readTempo(value)
  const count = sequence.count
  useEffect(() => {
    // На телефоне сразу оставляем клавишу ритма доступной над экранной клавиатурой.
    if (matchMedia('(pointer: coarse)').matches) pad.current?.focus({ preventScroll: true })
    else field.current?.select()
  }, [])
  function beat(time: number) {
    const next = tap(sequence, time)
    if (next === sequence) return
    setSequence(next)
    if (next.bpm !== null) setValue(String(next.bpm))
  }
  const apply = t('Apply', 'Применить')
  return (
    <Modal heading={t('Tempo', 'Темп')} close={() => close()}>
      <form
        className="tempo-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (bpm !== null) close(bpm)
        }}
        onKeyDown={(e) => {
          if (e.key === ' ' && (e.target === field.current || e.target === pad.current)) {
            e.preventDefault()
            if (!e.repeat) beat(e.timeStamp)
          }
        }}
      >
        <div className="tempo-meter">
          <label>
            <input
              ref={field}
              inputMode="numeric"
              autoComplete="off"
              maxLength={3}
              aria-label="BPM"
              aria-describedby="tempo-help"
              aria-invalid={bpm === null}
              value={value}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => {
                setSequence(silent)
                setValue(e.currentTarget.value)
              }}
            />
            BPM
          </label>
          <div className="tempo-pulses">
            <span aria-hidden="true">
              {[0, 1, 2, 3].map((i) => (
                <i key={i} className={(count - 1) % 4 === i ? 'on' : ''} />
              ))}
            </span>
            <span>
              {t('Taps', 'Удары')} {count}
            </span>
          </div>
        </div>
        <span className="tempo-live" role="status">
          {count > 0 ? (count === 1 ? t('Tap again', 'Ещё удар') : value + ' BPM') : ''}
        </span>
        <button
          ref={pad}
          className="tempo-pad"
          type="button"
          aria-keyshortcuts="Space"
          onPointerDown={(e) => {
            if (e.isPrimary && e.button === 0) beat(e.timeStamp)
          }}
          onClick={(e) => {
            if (!e.detail) beat(e.timeStamp)
          }}
        >
          <Pointer />
          {t('Tap tempo', 'Настучать темп')}
        </button>
        <p id="tempo-help" className={bpm === null ? 'tempo-error' : undefined}>
          {bpm === null
            ? t('Use a whole number from 60 to 180 BPM.', 'Введи целое число от 60 до 180 BPM.')
            : t(
                'Enter 60–180 BPM or tap the pad at least twice. You can also use Space.',
                'Введи 60–180 BPM или нажми на кнопку в такт хотя бы дважды. Можно нажимать пробел.',
              )}
        </p>
        <div className="tempo-actions">
          <button type="button" onClick={() => close()}>
            {t('Cancel', 'Отмена')}
          </button>
          <button className="primary" type="submit" disabled={bpm === null}>
            {apply}
          </button>
        </div>
      </form>
    </Modal>
  )
}
