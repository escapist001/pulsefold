import { useEffect, useState, type CSSProperties } from 'react'
import { Dices, LockKeyhole, LockKeyholeOpen, Undo2, Redo2, CopyCheck, Music2 } from 'lucide-react'
import type { Song, Track, Bank } from './types.ts'
import { voices } from './types.ts'
import { colors } from './radial.ts'
import { Dial, Fader } from './controls.tsx'
import { Display } from './Display.tsx'
import type { Translate } from './Sequencer.tsx'
import type { Gesture } from './history.ts'

const keyNames = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
const paths = [
  'M1 12h2c2 0 1-10 3-10s1 20 3 20 1-17 3-17 1 13 3 13 1-9 3-9 1 5 3 5h2',
  'M1 12h2l1-8 2 14 2-17 2 21 2-19 2 17 2-14 2 12 2-9 1 3h2',
  'M1 14 5 8v8l4-8v8l4-8v8l4-8v8l4-8v8l2-2',
  'M1 12c3-14 8-14 11 0s8 14 11 0',
  'M1 12h4V5h7v14h7v-7h4',
]
interface Props {
  song: Song
  t: Translate
  gesture: Gesture
  bank: Bank
  playing: boolean
  position: () => number
  update: (partial: Partial<Song>) => void
  track: (row: number, partial: Partial<Track>) => void
  preview: (row: number, shift: boolean) => void
  select: () => void
  keysEnabled: boolean
  master: number
  volume: (n: number) => void
  undo: () => void
  redo: () => void
  canUndo: boolean
  canRedo: boolean
  variation: () => void
  rhythm: () => void
  melody: () => void
  duplicate: () => void
}
export function Panel({
  song,
  t,
  gesture,
  bank,
  playing,
  position,
  update,
  track,
  preview,
  keysEnabled,
  select,
  master,
  volume,
  undo,
  redo,
  canUndo,
  canRedo,
  variation,
  rhythm,
  melody,
  duplicate,
}: Props) {
  const [hit, setHit] = useState(-1)
  function perform(row: number, shift: boolean) {
    preview(row, shift)
    setHit(row)
  }
  useEffect(() => {
    if (!keysEnabled) return
    function keyboard(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        e.repeat ||
        e.defaultPrevented ||
        document.querySelector('dialog[open]')
      )
        return
      const digit = /^(?:Digit|Numpad)([1-5])$/.exec(e.code)
      if (digit) {
        e.preventDefault()
        perform(Number(digit[1]) - 1, e.shiftKey)
      }
    }
    window.addEventListener('keydown', keyboard)
    return () => window.removeEventListener('keydown', keyboard)
  })
  const other = bank === 'a' ? 'B' : 'A'
  const action = t('Copy', 'Копировать') + ' ' + bank.toUpperCase() + ' → ' + other
  const allLocked = song.tracks.every((l) => l.locked)
  const melodyLocked = song.tracks[3].locked && song.tracks[4].locked
  const variationName = t('Variation', 'Вариация')
  return (
    <section className="controls" aria-label={t('Mixer', 'Микшер')}>
      <Display
        song={song}
        t={t}
        playing={playing}
        select={select}
        position={position}
        tempo={(bpm) => update({ bpm })}
        {...gesture}
      />
      <div className="dials">
        <Dial
          name={t('Swing', 'Свинг')}
          value={song.swing}
          max={60}
          text={song.swing + '%'}
          change={(swing) => update({ swing })}
          {...gesture}
        />
        <Dial
          name={t('Key', 'Тон')}
          value={song.root}
          max={11}
          text={keyNames[song.root] + ' min'}
          change={(root) => update({ root })}
          {...gesture}
        />
        <Dial
          name={t('Volume', 'Выход')}
          value={master}
          max={100}
          text={master + '%'}
          change={volume}
          {...gesture}
        />
      </div>
      <div className="mixer">
        {song.tracks.map((lane, i) => {
          const name = voices[i]
          const lock = lane.locked
            ? t('Unlock', 'Разблокировать')
            : t('Keep in variations', 'Сохранить при вариации')
          const Lock = lane.locked ? LockKeyhole : LockKeyholeOpen
          const silent = lane.muted || (!lane.solo && song.tracks.some((l) => l.solo))
          return (
            <div
              key={i}
              className={'lane' + (silent ? ' silent' : '')}
              data-voice={i}
              style={{ '--voice': colors[i] } as CSSProperties}
            >
              <button
                className="voice"
                title={name + ' · ' + (i + 1)}
                aria-label={t('Preview ', 'Послушать ') + name}
                aria-keyshortcuts={String(i + 1)}
                onPointerDown={(e) => {
                  if (e.button === 0) perform(i, e.shiftKey)
                }}
                onClick={(e) => {
                  if (!e.detail) perform(i, e.shiftKey)
                }}
                onAnimationEnd={() => setHit(-1)}
              >
                <span className={'voice-pad' + (hit === i ? ' hit' : '')}>
                  <svg width="26" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                    <path
                      d={paths[i]}
                      stroke="currentColor"
                      strokeWidth="1.85"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                {name}
              </button>
              <Fader
                name={name + t(' volume', ' громкость')}
                value={lane.volume}
                max={100}
                change={(volume) => track(i, { volume })}
                {...gesture}
              />
              <output>{lane.volume}</output>
              <button
                className="small-key mute"
                title={t('Mute ', 'Отключить ') + name}
                aria-label={t('Mute ', 'Отключить ') + name}
                aria-pressed={lane.muted}
                onClick={() => track(i, { muted: !lane.muted })}
              >
                M
              </button>
              <button
                className="small-key solo"
                title={t('Solo ', 'Соло ') + name}
                aria-label={t('Solo ', 'Соло ') + name}
                aria-pressed={lane.solo}
                onClick={() => track(i, { solo: !lane.solo })}
              >
                S
              </button>
              <button
                className="lock"
                title={lock + ' · ' + name}
                aria-label={t('Lock ', 'Защита ') + name}
                aria-pressed={lane.locked}
                onClick={() => track(i, { locked: !lane.locked })}
              >
                <Lock />
              </button>
            </div>
          )
        })}
      </div>
      <div className="morph">
        <button
          className="key bank"
          aria-pressed={bank === 'a'}
          aria-label={t('Pattern A', 'Ритм A')}
          onClick={() => update({ morph: 0 })}
        >
          A
        </button>
        <div className="blend">
          <div>
            <strong>{song.arranged ? t('Edit pattern', 'Правка ритма') : t('Morph', 'Переход')}</strong>
            <span>{song.arranged ? bank.toUpperCase() : 100 - song.morph + ' / ' + song.morph}</span>
          </div>
          {song.arranged ? (
            <small className="bank-note">{t('Edits affect all bars', 'Правки действуют на все такты')}</small>
          ) : (
            <Fader
              name={t('Morph', 'Переход')}
              value={song.morph}
              max={100}
              change={(morph) => update({ morph })}
              {...gesture}
            />
          )}
        </div>
        <button
          className="key bank"
          aria-pressed={bank === 'b'}
          aria-label={t('Pattern B', 'Ритм B')}
          onClick={() => update({ morph: 100 })}
        >
          B
        </button>
      </div>
      <div className="actions">
        <button
          className="key square"
          title={t('Undo', 'Отменить')}
          aria-label={t('Undo', 'Отменить')}
          disabled={!canUndo}
          onClick={undo}
        >
          <Undo2 />
        </button>
        <button
          className="key square"
          title={t('Redo', 'Вернуть')}
          aria-label={t('Redo', 'Вернуть')}
          disabled={!canRedo}
          onClick={redo}
        >
          <Redo2 />
        </button>
        <button className="key duplicate" title={action} aria-label={action} onClick={duplicate}>
          <CopyCheck />
          {bank.toUpperCase()} → {other}
        </button>
        <button
          className="key rhythm-key"
          disabled={allLocked}
          onClick={rhythm}
          title={
            allLocked ? t('Unlock a voice first', 'Сними защиту хотя бы одной дорожки') : t('Rhythm', 'Ритм')
          }
        >
          {t('Rhythm', 'Ритм')}
        </button>
        <button
          className="key melody-key"
          disabled={melodyLocked}
          aria-label={t('Melody', 'Мелодия')}
          title={
            melodyLocked ? t('Unlock Bass or Pluck', 'Сними защиту с Bass или Pluck') : t('Melody', 'Мелодия')
          }
          onClick={melody}
        >
          <Music2 />
          <span>{t('Melody', 'Мелодия')}</span>
        </button>
        <button
          className="key variation"
          title={allLocked ? t('Unlock a voice first', 'Сними защиту хотя бы одной дорожки') : variationName}
          onClick={variation}
          disabled={allLocked}
        >
          <Dices />
          {variationName}
        </button>
      </div>
    </section>
  )
}
