import { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  BookOpen,
  Download,
  Share2,
  ArrowUpRight,
  Check,
  HardDrive,
  MousePointer2,
  Clapperboard,
} from 'lucide-react'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './style.css'
import { createHistory } from './history.ts'
import { presets, decodeSong, encodeSong, mutate } from './model.ts'
import { Engine } from './audio.ts'
import type { Bank, Song, Track } from './types.ts'
import { Panel } from './Panel.tsx'
import { RhythmDialog } from './RhythmDialog.tsx'
import { ClipDialog } from './ClipDialog.tsx'
import { MelodyDialog } from './MelodyDialog.tsx'
import { Sequencer, type Translate } from './Sequencer.tsx'
import { Bounce, Share, Guide } from './dialogs.tsx'
import { Library } from './Library.tsx'
import { Arrangement, ImportDialog } from './Arrangement.tsx'
import { arrangedBars, atBar } from './model.ts'

const draft = 'pulsefold.draft.v1'
const previous = 'pulsefold.previous.v1'
function read(key: string) {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}
const openClip = new URLSearchParams(location.search).get('view') === 'clip'
const shared = decodeSong(location.hash.slice(1))
const initial = shared ?? decodeSong(read(draft) ?? '') ?? presets[0]
const history = createHistory(initial)
const audio = new Engine(() => history.song)
const position = () => audio.position()
type Dialog = 'export' | 'guide' | 'share' | 'library' | 'import' | 'rhythm' | 'melody' | 'clip' | null

function App() {
  const [song, showSong] = useState(initial)
  const [, refresh] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [picked, selectBar] = useState(0)
  const [audible, setAudible] = useState(0)
  const count = arrangedBars(song)
  const selected = Math.min(picked, Math.max(0, count - 1))
  const current = playing && count ? audible % count : selected
  const heard = atBar(song, current)
  useEffect(() => {
    if (!playing || !count) {
      setAudible(0)
      return
    }
    const timer = window.setInterval(() => setAudible(audio.bar()), 35)
    return () => window.clearInterval(timer)
  }, [playing, count])
  const [recording, setRecording] = useState(false)
  const [dialog, setDialog] = useState<Dialog>(openClip ? 'clip' : null)
  const [master, setMaster] = useState(80)
  const [accent, setAccent] = useState(false)
  const [saved, setSaved] = useState<boolean | null>(null)
  const [language, setLanguage] = useState(
    read('pulsefold.language') ?? (navigator.language.startsWith('ru') ? 'ru' : 'en'),
  )
  const t: Translate = (en, ru) => (language === 'en' ? en : ru)
  const [notice, setNotice] = useState(
    location.hash && !shared
      ? t('Invalid link. Opened your last loop.', 'Ссылка повреждена. Открыт последний ритм.')
      : shared
        ? t('Shared track · save a copy in My tracks', 'Сохрани копию в «Моих треках»')
        : '',
  )
  const started = useRef(false)
  const bank: Bank = song.morph < 50 ? 'a' : 'b'
  useEffect(() => {
    if (count) setRecording(false)
  }, [count])
  function close() {
    // Удаляем только команду показа. Ссылка с музыкой и внешние
    // параметры остаются на месте даже после закрытия диалога по Escape.
    if (openClip) {
      const url = new URL(location.href)
      if (url.searchParams.get('view') === 'clip') {
        url.searchParams.delete('view')
        window.history.replaceState(window.history.state, '', url)
      }
    }
    setDialog(null)
  }
  const sync = useCallback(() => {
    showSong(history.song)
    refresh((v) => v + 1)
    audio.syncMix()
  }, [])
  const gesture = {
    begin: history.begin,
    finish: () => {
      history.finish()
      sync()
    },
    cancel: () => {
      history.cancel()
      sync()
    },
  }
  const set = (s: Song) => {
    history.set(s)
    sync()
  }
  const undo = useCallback(() => {
    history.undo()
    sync()
  }, [sync])
  const redo = useCallback(() => {
    history.redo()
    sync()
  }, [sync])
  function update(partial: Partial<Song>) {
    set({ ...history.song, ...partial })
  }
  function track(row: number, partial: Partial<Track>) {
    update({ tracks: history.song.tracks.map((lane, i) => (i === row ? { ...lane, ...partial } : lane)) })
  }
  function paint(i: number, value: number) {
    const row = i >> 4
    const notes = [...history.song.tracks[row][bank]]
    notes[i % 16] = value
    track(row, { [bank]: notes })
    if (value && !started.current) void audio.preview(row).catch(audioError)
  }
  const audioError = useCallback(
    () =>
      setNotice(
        t(
          'Audio unavailable. Check your browser audio settings.',
          'Звук недоступен. Проверь настройки браузера.',
        ),
      ),
    [language],
  )
  const play = useCallback(() => {
    if (started.current) {
      audio.stop()
      started.current = false
      setPlaying(false)
      setRecording(false)
    } else {
      started.current = true
      setPlaying(true)
      void audio.start().catch(() => {
        started.current = false
        setPlaying(false)
        setRecording(false)
        audioError()
      })
    }
  }, [audioError])
  function record() {
    if (count) {
      setNotice(t('Switch to Loop to record into A or B', 'Перейди в «Цикл» для записи ритма A или B'))
      return
    }
    if (!recording) {
      if (!started.current) play()
      setNotice(t('Tap the colored pads or play keys 1–5', 'Играй на цветных клавишах или нажимай 1–5'))
    }
    setRecording(!recording)
  }
  function strike(row: number, shift = false) {
    if (!recording) {
      void audio.preview(row).catch(audioError)
      return
    }
    const step = audio.overdub(row, accent || shift)
    if (step < 0) return
    const existing = history.song.tracks[row][bank][step]
    const value = accent || shift ? 2 : 1
    if (existing !== value) paint(row * 16 + step, value)
  }
  useEffect(() => {
    if (!notice) return
    const timeout = window.setTimeout(() => setNotice(''), 3100)
    return () => clearTimeout(timeout)
  }, [notice])
  useEffect(() => {
    document.documentElement.lang = language
    try {
      localStorage.setItem('pulsefold.language', language)
    } catch {
      /* Язык действует до закрытия страницы. */
    }
  }, [language])
  useEffect(() => {
    // Прослушивание по чужой ссылке оставляет собственный черновик в покое.
    if (location.hash.slice(1) === encodeSong(song)) {
      setSaved(null)
      return
    }
    try {
      // Перед первым изменением трека по ссылке сохраняем предыдущий черновик.
      // Если места нет, не заменяем его новой версией.
      if (location.hash) {
        const old = localStorage.getItem(draft)
        if (decodeSong(location.hash.slice(1)) && old && old !== encodeSong(song))
          localStorage.setItem(previous, old)
        window.history.replaceState(null, '', location.pathname + location.search)
      }
      localStorage.setItem(draft, encodeSong(song))
      setSaved(true)
    } catch {
      setSaved(false)
    }
  }, [song])
  useEffect(() => {
    function onHash() {
      if (!location.hash) return
      const incoming = decodeSong(location.hash.slice(1))
      if (!incoming) {
        setNotice(t('Invalid loop link', 'Некорректная ссылка'))
        return
      }
      choose(incoming)
      setNotice(t('Shared track · save a copy in My tracks', 'Сохрани копию в «Моих треках»'))
    }
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [language])
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (dialog || e.altKey || e.defaultPrevented || document.querySelector('dialog[open]')) return
      const target = e.target as HTMLElement
      if (target.closest('input:not([type=range]), textarea, [contenteditable=true]')) return
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (e.metaKey || e.ctrlKey) return
      if (e.code === 'Space' && !target.closest('button:focus-visible')) {
        e.preventDefault()
        if (!e.repeat) play()
      }
      if (e.key === '?') setDialog('guide')
    }
    document.addEventListener('keydown', keys)
    return () => document.removeEventListener('keydown', keys)
  }, [dialog, play, undo, redo])
  function duplicate() {
    const target = bank === 'a' ? 'b' : 'a'
    update({ tracks: song.tracks.map((lane) => ({ ...lane, [target]: [...lane[bank]] })) })
    setNotice(t('Pattern copied to ', 'Рисунок скопирован в ') + target.toUpperCase())
  }
  function choose(s: Song) {
    selectBar(0)
    if (started.current) play()
    setRecording(false)
    set(s)
    close()
  }
  return (
    <main className="studio">
      <header>
        <h1>
          <img src="./mark.svg" width="38" height="38" alt="" />
          Pulsefold
        </h1>
        <span className="descriptor">{t('Rhythm studio', 'Ритм-студия')} 2.0</span>
        <nav>
          <button
            className="language"
            title={t('На русский', 'Switch to English')}
            onClick={() => setLanguage(language === 'en' ? 'ru' : 'en')}
          >
            {language === 'en' ? 'RU' : 'EN'}
          </button>
          <button
            className="guide-button"
            aria-label={t('Guide', 'Справка')}
            onClick={() => setDialog('guide')}
          >
            <BookOpen />
            <span>{t('Guide', 'Справка')}</span>
          </button>
          <button
            className="clip-button"
            aria-label={t('Video', 'Клип')}
            title={t('Music video', 'Музыкальный клип')}
            onClick={() => {
              if (started.current) play()
              setDialog('clip')
            }}
          >
            <Clapperboard />
            <span>{t('Video', 'Клип')}</span>
          </button>
          <button className="share" aria-label={t('Share', 'Поделиться')} onClick={() => setDialog('share')}>
            <Share2 />
            <span>{t('Share', 'Поделиться')}</span>
          </button>
          <button className="primary" onClick={() => setDialog('export')}>
            <Download />
            {t('Export', 'Экспорт')}
          </button>
        </nav>
      </header>
      <Arrangement
        {...{ song, t, playing, play, current, selected, update, gesture }}
        select={selectBar}
        open={() => setDialog('import')}
        library={() => setDialog('library')}
      />
      <div className="machine" data-playing={playing}>
        <div className="screws" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </div>
        <Sequencer
          {...gesture}
          song={heard}
          {...{ bank, t, playing, play, paint, position, accent, setAccent, recording, record }}
        />
        <Panel
          {...{ song, t, gesture, bank, playing, position, update, track, master, undo, redo, duplicate }}
          volume={(v) => {
            audio.setMaster(v / 100)
            setMaster(v)
          }}
          preview={strike}
          keysEnabled={!dialog}
          select={() => setDialog('library')}
          canUndo={history.canUndo}
          canRedo={history.canRedo}
          rhythm={() => {
            if (started.current) play()
            setDialog('rhythm')
          }}
          melody={() => {
            if (started.current) play()
            setDialog('melody')
          }}
          variation={() => set(mutate(song, bank, Math.floor(Math.random() * 4294967296)))}
        />
      </div>
      <footer>
        <div className="shortcuts">
          <span>
            <kbd>Space</kbd>
            {t('Play / stop', 'Старт / стоп')}
          </span>
          <span>
            <MousePointer2 />
            {t('Drag to draw', 'Проведи по клавишам')}
          </span>
          <span>
            <kbd>Shift</kbd> + {t('click to accent', 'клик для акцента')}
          </span>
        </div>
        <div className="saved-state">
          {saved ? (
            <>
              <Check />
              {t('Saved locally', 'Сохранено')}
            </>
          ) : saved === false ? (
            <>
              <HardDrive />
              {t('Session only', 'До перезагрузки')}
            </>
          ) : (
            <>
              <Share2 />
              {t('Shared loop', 'По ссылке')}
            </>
          )}
        </div>
        <a href="https://github.com/escapist001/pulsefold" target="_blank" rel="noopener noreferrer">
          GitHub <ArrowUpRight />
        </a>
      </footer>
      {notice && (
        <div className="notice" role="status">
          {notice}
        </div>
      )}
      {dialog === 'clip' && <ClipDialog {...{ song, master, t, close }} />}
      {dialog === 'melody' && (
        <MelodyDialog
          {...{ song, bank, t, master, close }}
          apply={(next) => {
            set(next)
            close()
          }}
        />
      )}
      {dialog === 'rhythm' && (
        <RhythmDialog
          {...{ song, bank, t, master, close }}
          apply={(next) => {
            set(next)
            close()
          }}
        />
      )}
      {dialog === 'guide' && <Guide {...{ close, t }} />}
      {dialog === 'import' && <ImportDialog {...{ close, t, choose }} />}
      {dialog === 'export' && <Bounce {...{ close, t, song }} />}
      {dialog === 'share' && <Share {...{ close, t, song }} />}
      {dialog === 'library' && (
        <Library
          {...{ close, t, song, choose }}
          shared={saved === null}
          prior={decodeSong(read(saved === null ? draft : previous) ?? '')}
          notify={setNotice}
        />
      )}
    </main>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {
      // В приватном окне браузер может запретить кэш. Работа с сетью по-прежнему доступна.
    })
  })
}
