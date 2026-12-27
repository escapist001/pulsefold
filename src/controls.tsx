import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react'
import type { Gesture } from './history.ts'

interface DialProps extends Gesture {
  name: string
  value: number
  min?: number
  max: number
  text?: string
  change: (value: number) => void
}
export function Dial({ name, value, min = 0, max, text, change, ...gesture }: DialProps) {
  const pointer = useRef<{ id: number; x: number; y: number; base: number } | null>(null)
  function set(v: number) {
    change(Math.max(min, Math.min(max, Math.round(v))))
  }
  function key(e: KeyboardEvent) {
    const values: Record<string, number> = {
      ArrowUp: value + 1,
      ArrowRight: value + 1,
      ArrowDown: value - 1,
      ArrowLeft: value - 1,
      PageUp: value + 5,
      PageDown: value - 5,
      Home: min,
      End: max,
    }
    if (Object.hasOwn(values, e.key)) {
      e.preventDefault()
      set(values[e.key])
    }
  }
  function release(e: PointerEvent, cancel = false) {
    if (pointer.current?.id !== e.pointerId) return
    pointer.current = null
    if (cancel) gesture.cancel()
    else gesture.finish()
  }
  const fraction = (value - min) / (max - min)
  return (
    <div
      className="dial"
      role="slider"
      aria-label={name}
      aria-valuetext={text}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={value}
      tabIndex={0}
      onKeyDown={key}
      onPointerDown={(e) => {
        if (e.button !== 0 || pointer.current) return
        e.currentTarget.setPointerCapture(e.pointerId)
        pointer.current = { id: e.pointerId, x: e.clientX, y: e.clientY, base: value }
        gesture.begin()
      }}
      onPointerMove={(e) => {
        const p = pointer.current
        if (p?.id !== e.pointerId) return
        const delta = p.y - e.clientY + (e.clientX - p.x)
        set(p.base + (delta * (max - min)) / 145)
      }}
      onPointerUp={(e) => {
        const p = pointer.current
        if (p && Math.hypot(p.x - e.clientX, p.y - e.clientY) < 3) {
          const rect = e.currentTarget.getBoundingClientRect()
          set(value + (e.clientX < rect.left + rect.width / 2 ? -1 : 1))
        }
        release(e)
      }}
      onPointerCancel={(e) => release(e, true)}
      onLostPointerCapture={(e) => release(e, true)}
    >
      <span className="knob-markings" style={{ '--angle': fraction * 270 + 'deg' } as CSSProperties}>
        <span className="knob">
          <i />
        </span>
      </span>
      <span className="dial-title">
        {name}
        <strong>{text ?? value}</strong>
      </span>
    </div>
  )
}

export function Fader({ name, value, max = 100, min = 0, change, ...gesture }: DialProps) {
  return (
    <input
      className="fader"
      type="range"
      min={min}
      max={max}
      value={value}
      aria-label={name}
      aria-valuetext={value + '%'}
      title={name + ' · ' + value + '%'}
      style={{ '--progress': value + '%' } as CSSProperties}
      onPointerDown={gesture.begin}
      onPointerUp={gesture.finish}
      onPointerCancel={gesture.cancel}
      onBlur={gesture.finish}
      onChange={(e) => change(e.currentTarget.valueAsNumber)}
    />
  )
}

export function Cover({ index }: { index: number }) {
  return (
    <span
      aria-hidden="true"
      className="cover"
      style={{ backgroundPosition: (index % 3) * 50 + '% ' + (index > 2 ? 100 : 0) + '%' }}
    />
  )
}
