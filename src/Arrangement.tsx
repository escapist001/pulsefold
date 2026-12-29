import { useRef, useState } from 'react'
import {
  AudioLines,
  Repeat,
  FileMusic,
  Play,
  Square,
  ArrowRightLeft,
  Copy,
  ChevronDown,
  LibraryBig,
} from 'lucide-react'
import { voices, type Song, type Section } from './types.ts'
import { arrangedBars } from './model.ts'
import { colors } from './radial.ts'
import type { Translate } from './Sequencer.tsx'
import { Modal } from './dialogs.tsx'
import type { Gesture } from './history.ts'
import './arrangement.css'

function shape(n: number, style: string, morph: number): Section[] {
  return Array.from({ length: n }, (_, i) => {
    const x = i / (n - 1)
    if (style === 'flat') return { morph, mask: 31 }
    if (style === 'rise') return { morph: Math.round(100 * x), mask: [5, 13, 15, 31][Math.floor(x * 3.99)] }
    if (style === 'break') return { morph: x < 0.5 ? 0 : 100, mask: i === Math.floor(n / 2) ? 20 : 31 }
    return { morph: Math.round(100 * (1 - Math.abs(2 * x - 1))), mask: 31 }
  })
}
type Props = {
  song: Song
  t: Translate
  playing: boolean
  play: () => void
  current: number
  selected: number
  select: (n: number) => void
  update: (s: Partial<Song>) => void
  open: () => void
  library: () => void
  gesture: Gesture
}
export function Arrangement({
  song,
  t,
  playing,
  play,
  current,
  selected,
  select,
  update,
  open,
  library,
  gesture,
}: Props) {
  const count = arrangedBars(song)
  const bars = song.arrangement ?? []
  const put = (arrangement: Section[]) => update({ arranged: true, arrangement })
  const edit = (index: number, patch: Partial<Section>) => {
    select(index)
    put(bars.map((bar, i) => (i === index ? { ...bar, ...patch } : bar)))
  }
  return (
    <section className="arr" aria-label={t('Arrangement', 'Аранжировка')}>
      <div className="arr-tools">
        <div className="switcher">
          <button aria-pressed={!count} onClick={() => count && update({ arranged: false })}>
            <Repeat />
            {t('Loop', 'Цикл')}
          </button>
          <button
            aria-pressed={!!count}
            onClick={() => !count && put(bars.length ? bars : shape(8, 'rise', song.morph))}
          >
            <AudioLines />
            {t('Song', 'Трек')}
          </button>
        </div>
        {!count ? (
          <span className="arr-intro">
            {bars.length
              ? t('Return to your arrangement with Song', 'Вернись к аранжировке кнопкой «Трек»')
              : t('Switch to Song to arrange up to 16 bars', 'В режиме «Трек» можно собрать до 16 тактов')}
          </span>
        ) : (
          <div className="arr-settings">
            <button
              className="arr-start"
              onClick={play}
              aria-label={playing ? t('Stop song', 'Остановить трек') : t('Play song', 'Играть трек')}
            >
              {playing ? <Square /> : <Play />}
            </button>
            <label>
              <span>{t('Bars', 'Такты')}</span>
              <select
                aria-label={t('Song length', 'Длина трека')}
                value={count}
                onChange={(e) => {
                  const n = Number(e.target.value)
                  select(Math.min(n - 1, selected))
                  put(Array.from({ length: n }, (_, i) => ({ ...bars[i % count] })))
                }}
              >
                {[2, 4, 8, 16].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
              <ChevronDown />
            </label>
            <label>
              <select
                aria-label={t('Fill arrangement', 'Заполнить трек')}
                value=""
                onChange={(e) => {
                  if (e.target.value) put(shape(count, e.target.value, song.morph))
                }}
              >
                <option value="" disabled>
                  {t('Fill…', 'Заполнить…')}
                </option>
                <option value="rise">{t('Build up', 'Разгон')}</option>
                <option value="break">{t('Breakdown', 'Брейк')}</option>
                <option value="wave">{t('A → B → A', 'A → B → A')}</option>
                <option value="flat">{t('Current loop', 'Текущий цикл')}</option>
              </select>
              <ChevronDown />
            </label>
            <button
              title={t('Reverse bars', 'Обратить порядок')}
              aria-label={t('Reverse bars', 'Обратить порядок')}
              onClick={() => {
                put([...bars].reverse())
                select(count - 1 - selected)
              }}
            >
              <ArrowRightLeft />
            </button>
            <button
              title={t('Copy to next bar', 'Копировать в следующий такт')}
              aria-label={t('Copy to next bar', 'Копировать в следующий такт')}
              onClick={() => edit((selected + 1) % count, bars[selected])}
            >
              <Copy />
            </button>
            <output>
              {playing
                ? String(current + 1).padStart(2, '0') + ' / ' + count
                : ((240 * count) / song.bpm).toFixed(1) + ' ' + t('s', 'с')}
            </output>
          </div>
        )}
        <button className="arr-library" onClick={library} aria-haspopup="dialog">
          <LibraryBig />
          {t('My tracks', 'Мои треки')}
        </button>
        <button className="arr-midi" onClick={open} aria-label={t('Import MIDI', 'Импорт MIDI')}>
          <FileMusic />
          <span>{t('Import MIDI', 'Импорт MIDI')}</span>
        </button>
      </div>
      {!!count && (
        <div className="arr-deck">
          <div
            className="arr-bars"
            style={{ gridTemplateColumns: 'repeat(' + count + ', minmax(36px,1fr))' }}
          >
            {bars.map((bar, i) => (
              <button
                key={i}
                aria-label={t('Bar ', 'Такт ') + (i + 1)}
                aria-pressed={selected === i}
                data-playing={playing && current === i}
                onClick={() => select(i)}
              >
                <span>{String(i + 1).padStart(2, '0')}</span>
                <div className="parts" aria-hidden="true">
                  {voices.map((v, k) => (
                    <i key={v} style={{ background: bar.mask & (1 << k) ? colors[k] : '#ffffff1c' }} />
                  ))}
                </div>
                <b>{bar.morph === 0 ? 'A' : bar.morph === 100 ? 'B' : bar.morph + '%'}</b>
              </button>
            ))}
          </div>
          <div className="arr-edit">
            <strong>
              {t('Bar ', 'Такт ')}
              {selected + 1}
            </strong>
            <div className="arr-voices">
              {voices.map((v, i) => (
                <button
                  key={v}
                  aria-pressed={!!(bars[selected].mask & (1 << i))}
                  aria-label={v + t(' in bar ', ' в такте ') + (selected + 1)}
                  onClick={() => edit(selected, { mask: bars[selected].mask ^ (1 << i) })}
                >
                  <i style={{ background: colors[i] }} />
                  {v}
                </button>
              ))}
            </div>
            <label>
              A
              <input
                type="range"
                min="0"
                max="100"
                aria-label={t('Bar blend', 'Переход такта')}
                value={bars[selected].morph}
                onPointerDown={(e) => {
                  gesture.begin()
                  e.currentTarget.setPointerCapture(e.pointerId)
                }}
                onPointerCancel={gesture.cancel}
                onLostPointerCapture={gesture.finish}
                onChange={(e) => edit(selected, { morph: Number(e.target.value) })}
              />
              B <output>{bars[selected].morph}%</output>
            </label>
          </div>
        </div>
      )}
    </section>
  )
}

export function ImportDialog({
  t,
  choose,
  close,
}: {
  t: Translate
  choose: (s: Song) => void
  close: () => void
}) {
  const [result, setResult] = useState<Song>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  async function load(file: File) {
    setLoading(true)
    setResult(undefined)
    setError('')
    try {
      const { importMidi, maxMidiBytes } = await import('./import-midi.ts')
      if (file.size > maxMidiBytes) {
        setError(t('Use a MIDI file up to 2 MB.', 'Выбери MIDI до 2 МБ.'))
        return
      }
      setResult(importMidi(new Uint8Array(await file.arrayBuffer()), file.name.replace(/\.midi?$/i, '')))
    } catch {
      setError(
        t(
          'Could not read notes. Try a type 0 or 1 MIDI file in 4/4.',
          'Не удалось прочитать ноты. Попробуй MIDI типа 0 или 1 в размере 4/4.',
        ),
      )
    } finally {
      setLoading(false)
    }
  }
  return (
    <Modal heading={t('Import MIDI', 'Импорт MIDI')} close={close}>
      <p>
        {t(
          'Turn the first two bars with notes into patterns A and B. Notes snap to sixteenths and play on the five built-in voices. Your file stays on this device.',
          'Первые два такта с нотами станут ритмами A и B. Ноты встанут на ближайшие шестнадцатые и зазвучат на пяти встроенных инструментах. Файл останется на устройстве.',
        )}
      </p>
      <input
        ref={picker}
        hidden
        type="file"
        accept=".mid,.midi,audio/midi"
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) void load(f)
          e.target.value = ''
        }}
      />
      <button
        className="mid-drop"
        disabled={loading}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          const f = e.dataTransfer.files[0]
          if (f && !loading) void load(f)
        }}
        onClick={() => picker.current?.click()}
      >
        <FileMusic />
        {loading ? '…' : t('Choose or drop MIDI', 'Выбери или перетащи MIDI')}
        <small>.mid / .midi · 2 MB</small>
      </button>
      {error && <p role="alert">{error}</p>}
      {result && (
        <>
          <div className="chosen">
            <strong>{result.name}</strong>
            <span>{result.bpm} BPM</span>
          </div>
          <p>
            {t(
              'This replaces the open loop. You can undo it.',
              'Новый ритм заменит открытый. Действие можно отменить.',
            )}
          </p>
          <button className="primary full" onClick={() => choose(result)}>
            {t('Load patterns', 'Загрузить ритмы')}
          </button>
        </>
      )}
    </Modal>
  )
}
