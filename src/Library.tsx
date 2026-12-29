import { useRef, useState } from 'react'
import { Archive, Check, Download, FileUp, History, Pencil, Plus, Trash2, X } from 'lucide-react'
import type { Song } from './types.ts'
import type { Translate } from './Sequencer.tsx'
import { Cover } from './controls.tsx'
import { Modal } from './dialogs.tsx'
import { arrangedBars, encodeSong, presets } from './model.ts'
import { maxBackupBytes, parseFile, projectFile, readShelf, songWithName, writeShelf } from './shelf.ts'
import './library.css'

interface Props {
  t: Translate
  song: Song
  shared: boolean
  prior: Song | null
  close: () => void
  choose: (song: Song) => void
  notify: (message: string) => void
}

function Details({ song, t }: { song: Song; t: Translate }) {
  const count = arrangedBars(song)
  return (
    <>
      <Cover index={song.preset} />
      <span className="track-meta">
        <strong title={song.name}>{song.name}</strong>
        <small>
          {song.bpm} BPM · {count ? count + t(' bars', count < 5 ? ' такта' : ' тактов') : t('Loop', 'Цикл')}
        </small>
      </span>
    </>
  )
}

export function Library({ song, t, shared, prior, close, choose, notify }: Props) {
  const [shelf, setShelf] = useState(readShelf)
  const [name, setName] = useState('')
  const [editing, setEditing] = useState(-1)
  const [confirm, setConfirm] = useState(-1)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [visible, setVisible] = useState(8)
  const [temporary, setTemporary] = useState<Song[]>([])
  const file = useRef<HTMLInputElement>(null)
  const form = useRef<HTMLInputElement>(null)
  const editButtons = useRef<(HTMLButtonElement | null)[]>([])
  const saved = shelf.songs
  const rows = [...temporary, ...saved]
  const filter = rows.length > 8 ? query.trim().toLowerCase() : ''
  const matching = rows
    .map((track, index) => ({ track, index }))
    .filter(({ track }) => track.name.toLowerCase().includes(filter))
  const recovery = prior && encodeSong(prior) !== encodeSong(song) ? prior : null
  const noStorage = t(
    'Storage unavailable. Download your project to keep it.',
    'Браузер не смог сохранить трек. Скачай проект на устройство.',
  )
  const invalidName = t('Use 1–48 characters without < or >.', 'Введи от 1 до 48 знаков без < и >.')

  function feedback(message = '', problem = '') {
    setStatus(message)
    setError(problem)
  }
  function persist(next: Song[]) {
    const result = writeShelf(shelf, next)
    if (result === 'changed') {
      setShelf(readShelf())
      setEditing(-1)
      setConfirm(-1)
      feedback(
        '',
        t(
          'Library changed in another tab. Review it and try again.',
          'Другая вкладка изменила библиотеку. Проверь список и повтори.',
        ),
      )
      return false
    }
    if (result === 'unavailable' || result === 'full') {
      feedback(
        '',
        result === 'full'
          ? t(
              'Library full. Back it up before removing tracks.',
              'Место закончилось. Скачай копию перед удалением треков.',
            )
          : noStorage,
      )
      return false
    }
    setShelf(result)
    setConfirm(-1)
    setEditing(-1)
    feedback()
    return true
  }
  function save() {
    const next = songWithName(song, name.trim() || song.name)
    if (!next) return feedback('', invalidName)
    const encoded = encodeSong(next)
    if (saved.some((s) => encodeSong(s) === encoded)) {
      feedback(
        t(
          'Already in My tracks. Try a different name for a new copy.',
          'Такая копия уже есть. Для новой измени название.',
        ),
      )
      return
    }
    if (!persist([next, ...saved])) return
    // При сохранении трека по ссылке черновик остаётся прежним до первой правки.
    if (shared) close()
    else choose(next)
    notify(t('Saved to My tracks · ', 'В «Моих треках» · ') + next.name)
  }

  function download(track?: Song) {
    try {
      const songs = track ? [track] : [song, ...saved, ...(recovery ? [recovery] : [])]
      const text = projectFile(track ? 'project' : 'library', songs)
      const blob = new Blob([text], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      const title = track ? track.name.replace(/[^\p{L}\p{N}-]+/gu, '-') : 'Pulsefold-library'
      a.download = (title || 'Pulsefold') + '.pulsefold.json'
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.setTimeout(() => URL.revokeObjectURL(a.href), 30000)
      feedback(t('Download started', 'Скачивание началось'))
    } catch {
      feedback(
        '',
        t('Download failed. Try sharing a link.', 'Не удалось скачать. Попробуй поделиться ссылкой.'),
      )
    }
  }

  async function restore(source: File) {
    setLoading(true)
    setTemporary([])
    setQuery('')
    setVisible(8)
    setEditing(-1)
    setConfirm(-1)
    feedback()
    try {
      if (source.size > maxBackupBytes) throw new Error()
      const loaded = parseFile(await source.text())
      if (!file.current) return
      const known = new Set(saved.map(encodeSong))
      const added = loaded.songs.filter((item) => !known.has(encodeSong(item)))
      if (!added.length) {
        feedback(t('These tracks are already in your library.', 'Все эти треки уже в библиотеке.'))
      } else if (persist([...added, ...saved])) {
        feedback(t('Added to My tracks · ', 'Добавлено в «Мои треки» · ') + added.length)
      } else {
        // Даже при запрете записи в браузере файл можно открыть и прослушать.
        setTemporary(added)
      }
    } catch {
      feedback(
        '',
        t(
          'Choose a valid .pulsefold.json file up to 2 MB.',
          'Выбери исправный файл .pulsefold.json до 2 МБ.',
        ),
      )
    } finally {
      setLoading(false)
    }
  }

  function focusEdit(i: number) {
    requestAnimationFrame(() => editButtons.current[i]?.focus())
  }
  return (
    <Modal close={close} heading={t('My tracks', 'Мои треки')}>
      <section className="library-current">
        <div className="library-now">
          <Details song={song} t={t} />
          <button
            className="project-download"
            onClick={() => download(song)}
            aria-label={t('Download project', 'Скачать проект')}
            title={t('Download project', 'Скачать проект')}
          >
            <Download />
            {t('Project', 'Проект')}
          </button>
        </div>
        <form
          className="save-form"
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <input
            ref={form}
            aria-label={t('Loop name', 'Название')}
            placeholder={t('Name your copy', 'Название копии')}
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={48}
          />
          <button className="primary" disabled={loading}>
            <Plus />
            {t('Save copy', 'Сохранить')}
          </button>
        </form>
        {shared && (
          <p>
            {t(
              'Save a copy of this shared track without replacing your draft.',
              'Сохрани трек по ссылке. Твой черновик останется на месте.',
            )}
          </p>
        )}
        {recovery && (
          <button className="draft-recovery" onClick={() => choose(recovery)} title={recovery.name}>
            <History />
            <span>
              {shared ? t('Local draft', 'Твой черновик') : t('Previous draft', 'Прошлый черновик')} ·{' '}
              {recovery.name}
            </span>
          </button>
        )}
      </section>
      <section className="library-list">
        <h3>
          {t('On this device', 'На этом устройстве')}
          <span>{saved.length}</span>
        </h3>
        <div className="library-files">
          <input
            hidden
            ref={file}
            type="file"
            accept=".json,application/json"
            aria-label={t('Pulsefold file', 'Файл Pulsefold')}
            onChange={(e) => {
              const selected = e.target.files?.[0]
              e.target.value = ''
              if (selected) void restore(selected)
            }}
          />
          <button disabled={loading} onClick={() => file.current?.click()}>
            <FileUp />
            {loading ? '…' : t('Import file', 'Из файла')}
          </button>
          <button
            onClick={() => download()}
            title={t('Download your draft and all saved tracks', 'Скачать черновик и все треки')}
          >
            <Archive />
            {t('Back up all', 'Скачать всё')}
          </button>
        </div>
        <div className="library-status" role="status">
          {status}
        </div>
        {(error || shelf.blocked) && <p role="alert">{error || noStorage}</p>}
        {!!temporary.length && (
          <p>
            {t(
              'Open a track from the file below. It will only be available in this tab.',
              'Открой трек из файла ниже. Он доступен только в этой вкладке.',
            )}
          </p>
        )}
        {rows.length > 8 && (
          <input
            type="search"
            aria-label={t('Find a track', 'Найти трек')}
            placeholder={t('Search by name', 'Поиск по названию')}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setVisible(8)
              setEditing(-1)
              setConfirm(-1)
            }}
          />
        )}
        {filter && !matching.length && <p>{t('No matching tracks.', 'Треков с таким названием нет.')}</p>}
        {!saved.length && !shelf.blocked && (
          <p>
            {t(
              'Save a copy or import a .pulsefold.json file. Backups include your draft and all saved tracks.',
              'Сохрани копию или импортируй файл .pulsefold.json. В общую копию войдут черновик и все треки.',
            )}
          </p>
        )}
        {matching.slice(0, visible).map(({ track: loop, index }) => {
          const i = index - temporary.length
          if (i < 0)
            return (
              <div key={i} className="saved">
                <button aria-label={loop.name} onClick={() => choose(loop)}>
                  <Details song={loop} t={t} />
                  <FileUp />
                </button>
              </div>
            )
          const title = t('Rename ', 'Переименовать ') + loop.name
          const del = t('Delete ', 'Удалить ') + loop.name
          const cancel = t('Cancel', 'Отмена')
          const saveLabel = t('Apply name', 'Применить название')
          return editing === i ? (
            <form
              key={i}
              className="saved renaming"
              onSubmit={(e) => {
                e.preventDefault()
                const track = songWithName(loop, String(new FormData(e.currentTarget).get('name')))
                if (!track) return feedback('', invalidName)
                if (saved.some((s, j) => j !== i && encodeSong(s) === encodeSong(track)))
                  return feedback('', t('An identical version already exists.', 'Такая копия уже есть.'))
                if (persist(saved.map((s, j) => (j === i ? track : s)))) {
                  feedback(t('Renamed · ', 'Новое название · ') + track.name)
                  focusEdit(i)
                }
              }}
            >
              <input
                autoFocus
                onFocus={(e) => e.target.select()}
                aria-label={t('New name', 'Новое название')}
                name="name"
                defaultValue={loop.name}
                maxLength={48}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault()
                    setEditing(-1)
                    feedback()
                    focusEdit(i)
                  }
                }}
              />
              <button
                className="icon-btn apply-rename"
                disabled={loading}
                aria-label={saveLabel}
                title={saveLabel}
              >
                <Check />
              </button>
              <button
                className="icon-btn"
                type="button"
                aria-label={cancel}
                title={cancel}
                onClick={() => {
                  setEditing(-1)
                  feedback()
                  focusEdit(i)
                }}
              >
                <X />
              </button>
            </form>
          ) : (
            <div className="saved" key={i}>
              <button aria-label={loop.name} title={loop.name} onClick={() => choose(loop)}>
                <Details song={loop} t={t} />
              </button>
              {confirm === i ? (
                <button
                  className="icon-btn"
                  aria-label={cancel}
                  title={cancel}
                  onClick={() => {
                    setConfirm(-1)
                    focusEdit(i)
                  }}
                >
                  <X />
                </button>
              ) : (
                <button
                  className="icon-btn"
                  ref={(node) => {
                    editButtons.current[i] = node
                  }}
                  disabled={loading}
                  aria-label={title}
                  title={title}
                  onClick={() => {
                    setEditing(i)
                    setConfirm(-1)
                    feedback()
                  }}
                >
                  <Pencil />
                </button>
              )}
              <button
                className="icon-btn remove-copy"
                aria-label={del}
                title={del}
                disabled={loading}
                aria-description={
                  confirm === i ? t('Press again to confirm', 'Нажми ещё раз для подтверждения') : undefined
                }
                data-confirm={confirm === i}
                onClick={() => {
                  if (confirm !== i) {
                    setEditing(-1)
                    setConfirm(i)
                    feedback()
                    return
                  }
                  if (persist(saved.filter((_, idx) => idx !== i))) {
                    feedback(t('Deleted · ', 'Удалено · ') + loop.name)
                    if (saved.length === 1) form.current?.focus()
                    else focusEdit(Math.min(i, saved.length - 2))
                  }
                }}
              >
                {confirm === i ? t('Delete?', 'Удалить?') : <Trash2 />}
              </button>
            </div>
          )
        })}
        {matching.length > visible && (
          <button className="more-tracks" onClick={() => setVisible((n) => n + 8)}>
            {t('Show more', 'Показать ещё')} · {visible} / {matching.length}
          </button>
        )}
      </section>
      <section className="library-list">
        <h3>{t('Presets', 'Пресеты')}</h3>
        <div className="sleeves">
          {presets.map((p) => (
            <button key={p.preset} onClick={() => choose(p)}>
              <Cover index={p.preset} />
              <strong>{p.name}</strong>
              <span>{p.bpm} BPM</span>
            </button>
          ))}
        </div>
      </section>
    </Modal>
  )
}
