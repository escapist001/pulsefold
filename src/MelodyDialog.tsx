import { useState, type CSSProperties } from 'react'
import { Play, Square, RotateCcw, LockKeyhole } from 'lucide-react'
import { voices, type Bank, type Song } from './types.ts'
import { Modal } from './dialogs.tsx'
import { colors } from './radial.ts'
import { degrees, editPitch, encodeSong, phrase } from './model.ts'
import { useRhythmPreview } from './useRhythmPreview.ts'
import type { Translate } from './Sequencer.tsx'
import './melody.css'

const piano = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const scale = [...degrees].reverse()

type Props = {
  song: Song
  bank: Bank
  master: number
  t: Translate
  close: () => void
  apply: (song: Song) => void
}

export function MelodyDialog({ song, bank, master, t, close, apply }: Props) {
  const [draft, setDraft] = useState(song)
  const [voice, select] = useState(song.tracks[4].locked ? 3 : 4)
  const [accent, setAccent] = useState(false)
  const [focus, setFocus] = useState(0)
  const lane = draft.tracks[voice]
  const pitches = phrase(draft, voice)
  const notes = lane[bank]
  const other = bank === 'a' ? 'b' : 'a'
  const { playing, step, toggle, audition, failed } = useRhythmPreview(draft, voice, bank, notes, master)
  const edited = draft !== song && encodeSong(draft) !== encodeSong(song)
  function keyName(interval: number) {
    const n = (voice === 3 ? 36 : 60) + draft.root + interval
    return piano[n % 12] + (Math.floor(n / 12) - 1)
  }
  return (
    <Modal heading={t('Melody', 'Мелодия')} close={close}>
      <div className="melody" style={{ '--tone': colors[voice] } as CSSProperties}>
        <div className="mel-tools">
          {[3, 4].map((v) => (
            <button
              type="button"
              className="key"
              key={v}
              disabled={song.tracks[v].locked}
              aria-pressed={voice === v}
              onClick={() => select(v)}
            >
              {song.tracks[v].locked ? <LockKeyhole size={14} /> : <i style={{ background: colors[v] }} />}
              {voices[v]}
            </button>
          ))}
          <button type="button" className="key mel-play" onClick={toggle}>
            {playing ? <Square size={14} fill="currentColor" /> : <Play size={14} fill="currentColor" />}
            {playing ? t('Stop', 'Стоп') : t('Listen', 'Слушать')}
          </button>
        </div>
        <div className="mel-screen">
          <div className="mel-display">
            <strong>{piano[draft.root]} min</strong>
            <span>{draft.bpm} BPM</span>
            <span>
              {t('Pattern', 'Ритм')} {bank.toUpperCase()}
            </span>
          </div>
          <div
            className="mel-grid"
            role="group"
            aria-label={t('Note grid', 'Сетка нот')}
            onKeyDown={(event) => {
              const next = (
                {
                  ArrowLeft: focus % 16 ? focus - 1 : focus,
                  ArrowRight: focus % 16 < 15 ? focus + 1 : focus,
                  ArrowDown: focus - 16,
                  ArrowUp: focus + 16,
                } as Record<string, number>
              )[event.key]
              if (next === undefined) return
              event.preventDefault()
              event.currentTarget.querySelector<HTMLButtonElement>('[data-cell="' + next + '"]')?.focus()
            }}
          >
            {[0, 8].map((start) => (
              <div key={start} className="mel-half">
                {scale.map((pitch, index) => (
                  <div className="mel-row" key={pitch}>
                    <span>{keyName(pitch)}</span>
                    {notes.slice(start, start + 8).map((value, offset) => {
                      const i = offset + start
                      const on = !!value && pitches[i] === pitch
                      const cell = (5 - index) * 16 + i
                      return (
                        <button
                          key={i}
                          type="button"
                          data-cell={cell}
                          tabIndex={cell === focus ? 0 : -1}
                          onFocus={() => setFocus(cell)}
                          aria-pressed={on}
                          aria-label={
                            t('Step ', 'Шаг ') +
                            (i + 1) +
                            ' · ' +
                            keyName(pitch) +
                            (on && value === 2 ? t(' accent', ' акцент') : '')
                          }
                          className={
                            (step === i ? 'mel-now ' : '') +
                            (pitches[i] === pitch && lane[other][i] && !on ? 'mel-ghost' : '')
                          }
                          onClick={(e) => {
                            const next = editPitch(draft, voice, bank, i, pitch, accent || e.shiftKey)
                            setDraft(next)
                            if (next.tracks[voice][bank][i]) audition(pitch)
                          }}
                        >
                          {on && value === 2 && <i />}
                        </button>
                      )
                    })}
                  </div>
                ))}
                <div className="mel-row mel-count" aria-hidden="true">
                  <span />
                  {notes.slice(start, start + 8).map((_, i) => (
                    <span className={step === start + i ? 'mel-index' : ''} key={i}>
                      {start + i + 1}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
        <div className="mel-options">
          <button type="button" className="key" aria-pressed={accent} onClick={() => setAccent(!accent)}>
            <i />
            {t('Accent', 'Акцент')}
          </button>
          <button type="button" className="key" disabled={!edited} onClick={() => setDraft(song)}>
            <RotateCcw size={15} />
            {t('Reset', 'Сбросить')}
          </button>
        </div>
        {failed && (
          <p role="alert">
            {t('Check your audio settings and try again.', 'Проверь настройки звука и попробуй ещё раз.')}
          </p>
        )}
        <p>
          {t('Tap to add or remove notes in ', 'Касание ставит или убирает ноту в ')}
          <b>{bank.toUpperCase()}</b>
          {t(
            '. Both patterns share pitches. Outlines show ',
            '. Высота общая для A и B. Контуром отмечен рисунок ',
          )}
          <b>{other.toUpperCase()}</b>.
        </p>
        <div className="rh-foot">
          <button type="button" className="key" onClick={close}>
            {t('Cancel', 'Отмена')}
          </button>
          <button type="button" className="key transport" disabled={!edited} onClick={() => apply(draft)}>
            {t('Apply', 'Применить')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
