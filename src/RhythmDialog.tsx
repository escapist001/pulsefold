import { useMemo, useState, type CSSProperties } from 'react'
import { Play, Square, LockKeyhole } from 'lucide-react'
import { voices, type Bank, type Song } from './types.ts'
import { Modal } from './dialogs.tsx'
import { colors } from './radial.ts'
import { rhythm, withRhythm } from './rhythm.ts'
import { useRhythmPreview } from './useRhythmPreview.ts'
import type { Translate } from './Sequencer.tsx'
import './rhythm.css'

type Props = {
  song: Song
  bank: Bank
  master: number
  t: Translate
  close: () => void
  apply: (next: Song) => void
}

function wheel(i: number, radius: number) {
  const a = (i * Math.PI) / 8
  return [100 + Math.sin(a) * radius, 100 - Math.cos(a) * radius]
}

export function RhythmDialog({ song, bank, master, t, close, apply }: Props) {
  const [row, select] = useState(() =>
    Math.max(
      0,
      song.tracks.findIndex((lane) => !lane.locked),
    ),
  )
  const [hits, setHits] = useState(5)
  const [shift, setShift] = useState(0)
  const [accents, setAccents] = useState(2)
  const notes = useMemo(() => rhythm(hits, shift, accents), [hits, shift, accents])
  const { playing, toggle, step, failed } = useRhythmPreview(song, row, bank, notes, master)
  const next = withRhythm(song, row, bank, notes)
  const path = notes.flatMap((n, i) => (n ? [wheel(i, 76).join(',')] : [])).join(' ')
  const controls = [
    {
      label: t('Hits', 'Удары'),
      value: hits,
      min: 1,
      max: 16,
      set: (n: number) => {
        setHits(n)
        setAccents((a) => Math.min(a, n))
      },
    },
    { label: t('Shift', 'Сдвиг'), value: shift, min: 0, max: 15, set: setShift },
    { label: t('Accents', 'Акценты'), value: accents, min: 0, max: hits, set: setAccents },
  ]
  return (
    <Modal close={close} heading={t('Rhythm', 'Ритм') + ' · ' + bank.toUpperCase()}>
      <div className="rhythm" style={{ '--voice': colors[row] } as CSSProperties}>
        <div className="rh-voices" role="group" aria-label={t('Instrument', 'Инструмент')}>
          {voices.map((voice, i) => (
            <button
              type="button"
              className="key"
              key={voice}
              onClick={() => select(i)}
              disabled={song.tracks[i].locked}
              aria-label={voice}
              aria-pressed={i === row}
            >
              {song.tracks[i].locked ? <LockKeyhole size={12} /> : <i style={{ background: colors[i] }} />}
              {voice}
            </button>
          ))}
        </div>
        <div className="rh-scope">
          <svg viewBox="0 0 200 200" aria-hidden="true">
            {[46, 76, 94].map((r) => (
              <circle key={r} fill="none" stroke="#424444" cx="100" cy="100" r={r} />
            ))}
            <polygon
              points={path}
              fill={colors[row]}
              fillOpacity=".08"
              stroke={colors[row]}
              strokeWidth="1.5"
            />
            {notes.map((n, i) => {
              const [x, y] = wheel(i, 76)
              const [a, b] = wheel(i, 93)
              return (
                <g key={i}>
                  <circle cx={a} cy={b} r={i % 4 ? 1 : 2.5} fill={i % 4 ? '#616363' : '#bcbdb7'} />
                  {n === 2 && (
                    <circle cx={x} cy={y} r={10} stroke={colors[row]} strokeWidth="1.2" fill="#222326" />
                  )}
                  <circle cx={x} cy={y} r={n ? 6 : 3} fill={n ? colors[row] : '#757675'} />
                  {i === step && <circle cx={x} cy={y} r="12" stroke="white" fill="none" strokeWidth="3" />}
                </g>
              )
            })}
          </svg>
          <div className="rh-audition">
            <span>{song.bpm} BPM</span>
            <strong>{hits} / 16</strong>
            <button className="key" type="button" onClick={toggle}>
              {playing ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
              {playing ? t('Stop', 'Стоп') : t('Listen', 'Слушать')}
            </button>
          </div>
        </div>
        {failed && (
          <p role="alert">
            {t('Check your audio settings and try again.', 'Проверь настройки звука и попробуй ещё раз.')}
          </p>
        )}
        <div className="rh-ranges">
          {controls.map((c) => (
            <label key={c.label}>
              {c.label}
              <input
                type="range"
                min={c.min}
                max={c.max}
                value={c.value}
                aria-label={c.label}
                onChange={(e) => c.set(e.currentTarget.valueAsNumber)}
              />
              <b>{c.value}</b>
            </label>
          ))}
        </div>
        <p>
          {t('Replace only', 'Заменить только партию')}{' '}
          <b>
            {voices[row]} · {bank.toUpperCase()}
          </b>
          {song.arranged ? t(' across all bars.', ' во всех тактах.') : '.'}
        </p>
        <div className="rh-foot">
          <button type="button" className="key" onClick={close}>
            {t('Cancel', 'Отмена')}
          </button>
          <button
            type="button"
            className="key transport"
            disabled={next === song}
            onClick={() => apply(next)}
          >
            {t('Apply', 'Применить')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
