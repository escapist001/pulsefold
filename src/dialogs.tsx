import { useState, useEffect, useRef, type ReactNode } from 'react'
import { X, Download, Check, Link2, Plus, Trash2, ArrowRight } from 'lucide-react'
import { encodeSong, decodeSong, hitsAt, presets, arrangedBars, atBar } from './model.ts'
import type { Song } from './types.ts'
import { Cover } from './controls.tsx'
import type { Translate } from './Sequencer.tsx'
import type { ExportRequest } from './export.worker.ts'

interface Common {
  t: Translate
  song: Song
  close: () => void
}
export function Modal({
  close,
  heading,
  children,
}: {
  close: () => void
  heading: string
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-heading"
      onCancel={close}
      onClick={(e) => {
        if (e.target === e.currentTarget) close()
      }}
    >
      <section className="dialog-content">
        <div className="dialog-heading">
          <h2 id="modal-heading">{heading}</h2>
          <button className="icon-btn" onClick={close} aria-label="Close / Закрыть">
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}

export function Bounce({ song, t, close }: Common) {
  const [format, setFormat] = useState<ExportRequest['format']>('wav')
  const length = arrangedBars(song)
  const [repeats, setBars] = useState(1)
  const bars = length || repeats
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const worker = useRef<Worker | null>(null)
  const silent = !Array.from({ length: length || 1 }, (_, b) => atBar(song, b)).some((s) =>
    Array.from({ length: 16 }, (_, i) => hitsAt(s, i).length).some(Boolean),
  )
  useEffect(
    () => () => {
      worker.current?.terminate()
    },
    [],
  )
  function save() {
    if (worker.current) return
    setBusy(true)
    setError(false)
    const fail = () => {
      worker.current?.terminate()
      worker.current = null
      setBusy(false)
      setError(true)
    }
    try {
      const render = new Worker(new URL('./export.worker.ts', import.meta.url), { type: 'module' })
      worker.current = render
      render.onmessage = ({ data }: MessageEvent<Blob>) => {
        if (!data) {
          fail()
          return
        }
        const a = document.createElement('a')
        a.href = URL.createObjectURL(data)
        a.download =
          (song.name.replace(/[^\p{L}\p{N}-]+/gu, '-').slice(0, 55) || 'Pulsefold') +
          '-' +
          song.bpm +
          'bpm-' +
          bars +
          'x.' +
          format
        document.body.appendChild(a)
        a.click()
        a.remove()
        window.setTimeout(() => URL.revokeObjectURL(a.href), 30000)
        close()
      }
      render.onerror = fail
      render.onmessageerror = fail
      render.postMessage({ song, bars, format } satisfies ExportRequest)
    } catch {
      fail()
    }
  }
  return (
    <Modal close={close} heading={length ? t('Export song', 'Экспорт трека') : t('Export loop', 'Экспорт')}>
      <div className="chosen">
        <Cover index={song.preset} />
        <strong>{song.name}</strong>
        <span>{song.bpm} BPM</span>
      </div>
      <div className="options formats">
        {(['wav', 'mid', 'zip'] as const).map((f) => (
          <button key={f} disabled={busy} onClick={() => setFormat(f)} aria-pressed={format === f}>
            <b>{f === 'wav' ? 'WAV' : f === 'mid' ? 'MIDI' : 'ZIP'}</b>
            <span>
              {f === 'zip'
                ? t('5 WAV stems', '5 WAV-файлов')
                : f === 'wav'
                  ? t('Stereo · 44.1 kHz', 'Стерео · 44,1 кГц')
                  : t('Five editable tracks', 'Пять дорожек')}
            </span>
          </button>
        ))}
      </div>
      <div className="duration">
        <strong>
          {t('Bars', 'Такты')}
          {length ? ' · ' + bars : ''}
        </strong>
        <span>
          {((bars * 240) / song.bpm).toFixed(2)} {t('sec', 'с')}
        </span>
      </div>
      {!length && (
        <div className="options">
          {[1, 2, 4, 8].map((n) => (
            <button disabled={busy} key={n} aria-pressed={n === bars} onClick={() => setBars(n)}>
              {n}
            </button>
          ))}
        </div>
      )}
      <p>
        {silent
          ? t('The mix is silent. Enable a track with a beat.', 'Сейчас тишина. Включи дорожку с нотами.')
          : format === 'zip'
            ? t(
                'One WAV per voice, aligned to the same start. Muted parts stay silent.',
                'У каждого инструмента свой WAV с общим началом. Отключённые партии останутся тихими.',
              )
            : format === 'mid'
              ? t(
                  'MIDI stores notes and timing. Your music software provides the sounds.',
                  'В MIDI сохранятся ноты и ритм. Тембры выберешь в своей программе.',
                )
              : t(
                  'Uses the track mix and morph position. The volume knob only affects monitoring.',
                  'Сохраним микс дорожек и положение ползунка A/B. Ручка выхода влияет только на прослушивание.',
                )}
      </p>
      {error && (
        <p role="alert">
          {t('Could not render. Try a shorter loop.', 'Не удалось сохранить. Попробуй меньше тактов.')}
        </p>
      )}
      <button className="primary full" disabled={busy || silent} onClick={save}>
        <Download />
        {busy
          ? t('Rendering…', 'Собираю…')
          : t('Download ', 'Скачать ') + (format === 'mid' ? 'MIDI' : format.toUpperCase())}
      </button>
    </Modal>
  )
}

export function Share({ song, t, close }: Common) {
  const [status, setStatus] = useState('')
  const [poster, setPoster] = useState('')
  const [failed, setFailed] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const url = new URL(location.href)
  url.hash = encodeSong(song)
  useEffect(() => {
    let active = true,
      release = ''
    import('./poster.ts')
      .then(({ makePoster }) => makePoster(song, url.href))
      .then((src) => {
        if (active) {
          release = src
          setPoster(src)
        } else URL.revokeObjectURL(src)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
      if (release) URL.revokeObjectURL(release)
    }
  }, [song])
  async function copy() {
    try {
      await navigator.clipboard.writeText(url.href)
      setStatus('done')
    } catch {
      input.current?.select()
      setStatus('manual')
    }
  }
  return (
    <Modal
      close={close}
      heading={arrangedBars(song) ? t('Share song', 'Поделиться треком') : t('Share loop', 'Поделиться')}
    >
      <div className="poster-content">
        {poster && (
          <img
            src={poster}
            width="1600"
            height="2000"
            alt={t('Loop poster with QR code', 'Постер ритма с QR-кодом')}
          />
        )}
        {!poster && (
          <span>
            {failed
              ? t('Poster unavailable. Share the link below.', 'Постер недоступен. Скопируй ссылку ниже.')
              : t('Printing poster…', 'Готовлю постер…')}
          </span>
        )}
      </div>
      <p>
        {t(
          'Anyone with this link can play and edit their own copy. Both patterns and your mix travel in the link.',
          'По ссылке можно послушать ритм и изменить свою копию. В ней оба рисунка и настройки микса.',
        )}
      </p>
      <input
        ref={input}
        aria-label={t('Editable link', 'Ссылка')}
        readOnly
        value={url.href}
        onFocus={(e) => e.currentTarget.select()}
      />
      <div className="share-buttons">
        {poster && (
          <a href={poster} download={'Pulsefold-' + song.bpm + 'bpm.png'}>
            <Download size={18} />
            {t('Poster', 'Постер')} PNG
          </a>
        )}
        <button className="primary full" onClick={copy}>
          {status === 'done' ? (
            <>
              <Check />
              {t('Copied', 'Скопировано')}
            </>
          ) : (
            <>
              <Link2 />
              {t('Copy link', 'Скопировать')}
            </>
          )}
        </button>
      </div>
      {status === 'manual' && (
        <p role="alert">{t('Select and copy the link above.', 'Скопируй выделенную ссылку вручную.')}</p>
      )}
    </Modal>
  )
}

const shelf = 'pulsefold.shelf.v1'
function readShelf(): Song[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(shelf) ?? '[]')
    return Array.isArray(list) ? list.map(decodeSong).filter((s): s is Song => s !== null) : []
  } catch {
    return []
  }
}
export function Library({ song, t, close, choose }: { choose: (s: Song) => void } & Common) {
  const [saved, setSaved] = useState(readShelf)
  const [name, setName] = useState('')
  const [confirm, setConfirm] = useState(-1)
  const [error, setError] = useState(false)
  function persist(next: Song[]) {
    try {
      localStorage.setItem(shelf, JSON.stringify(next.map(encodeSong)))
      setSaved(next)
      setConfirm(-1)
      setError(false)
      return true
    } catch {
      setError(true)
      return false
    }
  }
  function save() {
    const loop = { ...song, name: name.trim() || song.name }
    if (!decodeSong(encodeSong(loop))) {
      setError(true)
      return
    }
    if (persist([loop, ...saved])) choose(loop)
  }
  return (
    <Modal close={close} heading={t('Loop library', 'Библиотека')}>
      <div className="sleeves">
        {presets.map((p) => (
          <button key={p.preset} onClick={() => choose(p)}>
            <Cover index={p.preset} />
            <strong>{p.name}</strong>
            <span>{p.bpm} BPM</span>
          </button>
        ))}
      </div>
      <h3>{t('Saved on this device', 'На этом устройстве')}</h3>
      <form
        className="save-form"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <input
          aria-label={t('Loop name', 'Название')}
          placeholder={song.name}
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={48}
        />
        <button className="primary">
          <Plus />
          {t('Save copy', 'Сохранить')}
        </button>
      </form>
      {error && (
        <p role="alert">
          {t(
            'Check the name and allow local storage, or share by link.',
            'Проверь название и разреши запись в браузере или поделись ссылкой.',
          )}
        </p>
      )}
      {saved.map((loop, i) => (
        <div className="saved" key={i}>
          <button onClick={() => choose(loop)}>
            <Cover index={loop.preset} />
            <strong>{loop.name}</strong>
            <ArrowRight />
          </button>
          <button
            className="icon-btn"
            aria-label={t('Delete ', 'Удалить ') + loop.name}
            onClick={() => {
              if (confirm === i) persist(saved.filter((_, idx) => idx !== i))
              else setConfirm(i)
            }}
          >
            {confirm === i ? t('Delete?', 'Удалить?') : <Trash2 />}
          </button>
        </div>
      ))}
    </Modal>
  )
}

export function Guide({ t, close }: Omit<Common, 'song'>) {
  return (
    <Modal close={close} heading={t('Play Pulsefold', 'Как играть')}>
      <div className="guide">
        {[
          [
            t('Explore in 3D', 'Рассмотри в 3D'),
            t(
              'Press 3D and move over the wheel. The layers button lifts each ring. On a touch screen, drag the metal rim to tilt.',
              'Нажми 3D и проведи по колесу. Кнопка со слоями раздвинет кольца. На сенсорном экране тяни за металлический обод.',
            ),
          ],
          [
            t('Record a rhythm', 'Запиши ритм'),
            t(
              'Turn on REC and tap the colored pads or keys 1–5. Each hit lands on the closest step of the lit pattern. Turn REC off to keep listening. No microphone is used.',
              'Нажми REC и сыграй на цветных клавишах или цифрах 1–5. Удары попадут на ближайшие шаги выбранного рисунка. Нажми REC ещё раз, чтобы закончить запись. Микрофон не нужен.',
            ),
          ],
          [
            t('Press play', 'Нажми Play'),
            t(
              'Start with the center button or Space. A full turn is one bar. Rings run from Kick on the outside to Pluck in the center.',
              'Нажми на центр колеса или пробел. Оборот длится один такт. Снаружи звучит Kick, у центра — Pluck.',
            ),
          ],
          [
            t('Draw notes', 'Рисуй ноты'),
            t(
              'Tap a pad to switch it on or off. Drag to paint. Hold, Shift-click or enable Accent for a louder hit marked with a dot. Use the grid button for arrow keys and Enter.',
              'Нажимай клавиши или проведи по ним. Для сильного удара с точкой удерживай клавишу, зажми Shift или включи «Акцент». В сетке работают стрелки и Enter.',
            ),
          ],
          [
            t('Blend A and B', 'Смешай A и B'),
            t(
              'Drag Morph to blend the hits. The lit bank is the one you edit. A → B copies that pattern to the other side. Undo restores changes, even preset switches.',
              'Передвигай ползунок между двумя ритмами. Выделенная буква показывает, какой из них ты меняешь. A → B копирует рисунок. Отменить можно даже смену пресета.',
            ),
          ],
          [
            t('Shape the mix', 'Настрой микс'),
            t(
              'Drag knobs up or sideways. Tap their left or right half for one step. The key sets the minor pentatonic scale. Tap a voice to hear it. M mutes it, S plays it solo.',
              'Потяни ручку вверх или в сторону. Нажатие на левую или правую половину меняет значение на шаг. Ноты звучат в минорной пентатонике. Нажми на тембр для пробы. M отключает дорожку, S оставляет её соло.',
            ),
          ],
          [
            t('Arrange a song', 'Собери трек'),
            t(
              'Switch to Song. Pick a bar and set its A/B mix and voices. Fill creates a new arrangement. Loop returns to recording without losing your song.',
              'Выбери «Трек». Нажми на такт и настрой его инструменты и смесь A/B. «Заполнить» заменяет аранжировку. Вернись в «Цикл» для записи, трек сохранится.',
            ),
          ],
          [
            t('Find variations', 'Сделай вариацию'),
            t(
              'Lock the parts you like. Variation rewrites unlocked rhythms in the active bank. Open the cover to save a copy or choose another loop.',
              'Закрой замки на удачных дорожках. «Вариация» меняет остальные в активном ритме. Нажми на обложку, чтобы сохранить копию или выбрать другой ритм.',
            ),
          ],
        ].map(([title, desc]) => (
          <div key={title}>
            <strong>{title}</strong>
            <p>{desc}</p>
          </div>
        ))}
      </div>
      <button className="primary full" onClick={close}>
        {t('Back to instrument', 'К инструменту')}
      </button>
    </Modal>
  )
}
