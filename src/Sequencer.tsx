import { useEffect, useRef, useState, type PointerEvent, type CSSProperties, type KeyboardEvent } from 'react'
import { Box, CircleDot, Grid3x3, Play, Square, Layers } from 'lucide-react'
import { Flat } from './flat.tsx'
import { readPads, locate, playKey, colors, type Wheel, type WheelState } from './radial.ts'
import type { Gesture } from './history.ts'
import { voices, type Song, type Bank } from './types.ts'

export type Translate = (en: string, ru: string) => string
interface Props extends Gesture {
  song: Song
  bank: Bank
  t: Translate
  playing: boolean
  play: () => void
  paint: (index: number, value: number) => void
  position: () => number
  accent: boolean
  setAccent: (value: boolean) => void
  recording: boolean
  record: () => void
}
type Stroke = { id: number; start: number; last: number; value: number; visited: Set<number>; long?: number }
export function Sequencer({
  song,
  bank,
  t,
  playing,
  play,
  paint,
  begin,
  finish,
  cancel,
  position,
  accent,
  setAccent,
  record,
  recording,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const model = useRef<Wheel | null>(null)
  const [status, setStatus] = useState<'ready' | 'flat' | 'loading'>('loading')
  const [grid, setGrid] = useState(false)
  const [tilt, setTilt] = useState(false)
  const [separated, separate] = useState(false)
  const [over, setOver] = useState(-1)
  const [down, setDown] = useState(-1)
  const [focus, setFocus] = useState(0)
  const [flatStep, setFlatStep] = useState(-1)
  const gesture = useRef<Stroke | null>(null)
  const pads = readPads(song, bank)
  const state = useRef<WheelState>({
    pads,
    playing,
    tilt,
    separated,
    over,
    down,
    step: -1,
    x: 0,
    y: 0,
    reduced: false,
  })
  const playTitle = playing ? t('Stop', 'Стоп') : t('Play', 'Играть')
  const Transport = playing ? Square : Play
  const gridArea = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let alive = true
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    function motion() {
      state.current.reduced = reduce.matches
      model.current?.update(state.current)
    }
    reduce.addEventListener('change', motion)
    motion()
    function fallback() {
      if (!alive) return
      model.current?.dispose()
      model.current = null
      setTilt(false)
      setStatus('flat')
    }
    import('./turntable.ts')
      .then(({ createWheel }) => {
        if (!canvas.current || !alive) return
        model.current = createWheel(canvas.current, fallback)
        model.current.update(state.current)
        setStatus('ready')
      })
      .catch(fallback)
    return () => {
      alive = false
      model.current?.dispose()
      clearTimeout(gesture.current?.long)
      reduce.removeEventListener('change', motion)
    }
  }, [])
  useEffect(() => {
    Object.assign(state.current, { pads, playing, tilt, separated: tilt && separated, over, down })
    if (!grid) model.current?.update(state.current)
  })
  useEffect(() => {
    let frame = 0,
      previous = -2
    function tick() {
      const value = playing ? position() : -1
      const step = Math.floor(value)
      state.current.step = value
      if (grid || status !== 'ready') {
        if (step !== previous) setFlatStep(step)
      } else if (!state.current.reduced || step !== previous) model.current?.update(state.current)
      previous = step
      if (playing) frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [playing, grid, status, position])
  function hit(e: PointerEvent<HTMLDivElement>) {
    if (grid) {
      const button = document.elementFromPoint(e.clientX, e.clientY)?.closest('button[data-cell]')
      return button ? Number(button.getAttribute('data-cell')) : -1
    }
    const rect = e.currentTarget.getBoundingClientRect()
    const x = ((e.clientX - rect.left) / rect.width) * 600 - 300
    const y = 300 - ((e.clientY - rect.top) / rect.height) * 600
    return model.current?.hit(x, y) ?? locate(x, y)
  }
  function valueFor(i: number, shift: boolean) {
    const level = pads[i].level
    return shift || accent ? (level === 2 ? 1 : 2) : level ? 0 : 1
  }
  function press(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || gesture.current) return
    const i = hit(e)
    if (i < 0 && !tilt) return
    e.currentTarget.setPointerCapture(e.pointerId)
    const value = i < 0 || i === playKey ? 0 : valueFor(i, e.shiftKey)
    const stroke: Stroke = { id: e.pointerId, start: i, last: i, value, visited: new Set([i]) }
    gesture.current = stroke
    setDown(i)
    if (i < 0 || i === playKey) return
    begin()
    paint(i, value)
    if (!e.shiftKey && !accent) {
      stroke.long = window.setTimeout(() => {
        if (gesture.current === stroke && stroke.visited.size === 1) {
          stroke.value = 2
          paint(i, 2)
        }
      }, 450)
    }
  }
  function move(e: PointerEvent<HTMLDivElement>) {
    const stroke = gesture.current
    if (stroke && stroke.id !== e.pointerId) return
    const i = hit(e)
    if (tilt && (!stroke || stroke.start < 0)) {
      const box = e.currentTarget.getBoundingClientRect()
      state.current.x = ((e.clientX - box.left) / box.width) * 2 - 1
      state.current.y = ((e.clientY - box.top) / box.height) * 2 - 1
      model.current?.update(state.current)
    }
    setOver(i)
    if (
      !stroke ||
      stroke.start === playKey ||
      stroke.start < 0 ||
      i < 0 ||
      i === playKey ||
      i === stroke.last
    )
      return
    clearTimeout(stroke.long)
    stroke.last = i
    setDown(i)
    if (stroke.visited.has(i)) return
    stroke.visited.add(i)
    paint(i, stroke.value)
  }
  function release(e: PointerEvent<HTMLDivElement>, abort = false) {
    const stroke = gesture.current
    if (!stroke || stroke.id !== e.pointerId) return
    gesture.current = null
    clearTimeout(stroke.long)
    setDown(-1)
    if (e.pointerType !== 'mouse') setOver(-1)
    if (stroke.start === playKey) {
      if (!abort && hit(e) === playKey) play()
    } else if (stroke.start >= 0) {
      if (abort) cancel()
      else finish()
    }
  }
  function navigate(e: KeyboardEvent, i: number) {
    const next: Record<string, number> = {
      ArrowUp: (i + 64) % 80,
      ArrowDown: (i + 16) % 80,
      ArrowLeft: (i + 79) % 80,
      ArrowRight: (i + 1) % 80,
      Home: i - (i % 16),
      End: i - (i % 16) + 15,
    }
    if (Object.hasOwn(next, e.key)) {
      e.preventDefault()
      const index = next[e.key]
      setFocus(index)
      gridArea.current?.querySelectorAll('button')[index].focus()
    }
  }
  const gridTitle = grid ? t('Circular view', 'Кольца') : t('Grid view', 'Сетка')
  return (
    <section className={'instrument' + (grid ? ' grid-mode' : '')} aria-label={t('Sequencer', 'Секвенсор')}>
      <div className="view-switch">
        <button
          className="tool"
          title={gridTitle}
          aria-label={gridTitle}
          onClick={() => {
            setGrid(!grid)
            setTilt(false)
          }}
        >
          {grid ? <CircleDot /> : <Grid3x3 />}
        </button>
        {!grid && status === 'ready' && (
          <button
            className="tool view-3d"
            title={t('Tilt 3D model', 'Наклонить модель')}
            aria-label={t('Tilt 3D model', 'Наклонить модель')}
            aria-pressed={tilt}
            onClick={() => {
              state.current.x = state.current.y = 0
              setTilt(!tilt)
              separate(false)
            }}
          >
            <Box />
            3D
          </button>
        )}
        {tilt && (
          <button
            className="tool"
            aria-label={t('Separate rings', 'Раздвинуть кольца')}
            title={t('Separate rings', 'Раздвинуть кольца')}
            aria-pressed={separated}
            onClick={() => separate(!separated)}
          >
            <Layers />
          </button>
        )}
      </div>
      <button
        className="tool record"
        aria-label={t('Record hits', 'Запись ударов')}
        title={t('Record hits on keys 1–5', 'Запись ударов с клавиш 1–5')}
        aria-pressed={recording}
        onClick={record}
      >
        <i />
        REC
      </button>
      <div className="wheel-wrap" hidden={grid}>
        <div
          className={'wheel' + (tilt ? ' tilted' : '')}
          data-hit={over}
          onPointerDown={press}
          onPointerMove={move}
          onPointerLeave={() => {
            setOver(-1)
            state.current.x = state.current.y = 0
            model.current?.update(state.current)
          }}
          onPointerUp={(e) => release(e)}
          onPointerCancel={(e) => release(e, true)}
          onLostPointerCapture={(e) => release(e, true)}
          onContextMenu={(e) => e.preventDefault()}
        >
          {status !== 'ready' && (
            <Flat state={{ ...state.current, pads, playing, down, over, step: flatStep }} />
          )}
          <canvas ref={canvas} aria-hidden="true" style={{ opacity: status === 'ready' ? 1 : 0 }} />
          <button
            className="play-target"
            aria-label={playTitle}
            onClick={(e) => {
              if (e.detail === 0) play()
            }}
          />
        </div>
      </div>
      {grid && (
        <div className="linear">
          <button className="key transport" onClick={play}>
            <Transport fill="currentColor" />
            {playTitle}
          </button>
          <div
            ref={gridArea}
            className="step-grid"
            aria-label={t('Steps', 'Шаги')}
            onPointerDown={press}
            onPointerMove={move}
            onPointerUp={(e) => release(e)}
            onPointerCancel={(e) => release(e, true)}
            onLostPointerCapture={(e) => release(e, true)}
            onContextMenu={(e) => e.preventDefault()}
          >
            {pads.map((p, i) => {
              const row = i >> 4,
                step = i % 16
              return (
                <button
                  key={i}
                  style={{ '--voice': colors[row], '--strength': p.strength } as CSSProperties}
                  aria-label={voices[row] + ' ' + (step + 1) + (p.level === 2 ? t(' accent', ' акцент') : '')}
                  aria-pressed={p.level > 0}
                  tabIndex={i === focus ? 0 : -1}
                  data-cell={i}
                  data-level={p.level}
                  data-current={step === flatStep}
                  onFocus={() => setFocus(i)}
                  onKeyDown={(e) => navigate(e, i)}
                  onClick={(e) => {
                    if (e.detail === 0) paint(i, valueFor(i, e.shiftKey))
                  }}
                >
                  {p.level === 2 ? <i /> : null}
                  <span>{step + 1}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}
      <button
        className="accent tool"
        aria-pressed={accent}
        title={t('Paint accented steps', 'Рисовать с акцентом')}
        onClick={() => setAccent(!accent)}
      >
        <i />
        {t('Accent', 'Акцент')}
      </button>
      <div className="vent" aria-hidden="true">
        {Array.from({ length: 8 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
    </section>
  )
}
