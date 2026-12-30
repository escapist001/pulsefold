import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Play, Pause, Camera, Film, Download, Square, AudioLines, Check } from 'lucide-react'
import type { Translate } from './Sequencer.tsx'
import type { Song } from './types.ts'
import { arrangedBars } from './model.ts'
import { Modal } from './dialogs.tsx'
import {
  clipScore,
  clipTime,
  clipFile,
  clipFormats,
  type ClipFormat,
  type ClipStyle,
  type ClipSettings,
  type ClipScore,
} from './clip.ts'
import { paintClip } from './clipArt.ts'
import { useClipAudio, useClipPlayer } from './clipPreview.ts'
import './clip.css'

const formats = Object.keys(clipFormats) as ClipFormat[]
const styles: ClipStyle[] = ['orbit', 'bloom', 'echo']

function Sample({ style, score, pcm }: { style: ClipStyle; score: ClipScore; pcm?: AudioBuffer }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    paintClip(
      ref.current!.getContext('2d')!,
      score,
      { format: '1:1', style, artist: '', title: '' },
      0.25,
      pcm,
    )
  }, [style, score, pcm])
  return (
    <span className="clip-sample">
      <canvas aria-hidden="true" ref={ref} width={225} height={225} />
    </span>
  )
}

function download(file: Blob, name: string) {
  const a = document.createElement('a')
  a.download = name
  a.href = URL.createObjectURL(file)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 60000)
}

type Props = { song: Song; master: number; t: Translate; close: () => void }
export function ClipDialog({ song, t, master, close }: Props) {
  const [style, setStyle] = useState<ClipStyle>('orbit')
  const [format, setFormat] = useState<ClipFormat>('1:1')
  const [title, setTitle] = useState(song.name)
  const [artist, setArtist] = useState('')
  const [repeats, setRepeats] = useState(4)
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ blob: Blob; name: string }>()
  const job = useRef<AbortController | null>(null)
  const preview = useRef<HTMLCanvasElement>(null)
  const score = useMemo(() => clipScore(song, repeats), [song, repeats])
  const loaded = useClipAudio(song, score)
  const pcm = loaded?.pcm
  const player = useClipPlayer(pcm, master, score)
  const settings: ClipSettings = useMemo(
    () => ({ style, format, title, artist }),
    [style, format, title, artist],
  )
  const names = { orbit: t('Orbit', 'Орбита'), bloom: t('Bloom', 'Цветение'), echo: t('Echo', 'Эхо') }
  const [width, height] = clipFormats[format]
  const fileName = clipFile(title, settings)
  const arranged = arrangedBars(song)
  const previewTime = player.time
  const currentBar = Math.min(score.bars - 1, Math.floor(((previewTime + 1e-10) * song.bpm) / 240))
  useLayoutEffect(() => {
    const c = preview.current!.getContext('2d', { alpha: false })
    if (c) paintClip(c, score, settings, previewTime, pcm)
  }, [score, settings, previewTime, pcm])
  useLayoutEffect(() => {
    setResult(undefined)
    setError('')
  }, [settings, score])
  useLayoutEffect(
    () => () => {
      job.current?.abort()
      job.current = null
    },
    [],
  )
  function snapshot() {
    player.stop()
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const c = canvas.getContext('2d')
    const fail = () =>
      setError(t('Could not save this frame. Try again.', 'Кадр не сохранился. Попробуй ещё раз.'))
    if (!c) {
      fail()
      return
    }
    paintClip(c, score, settings, previewTime, pcm)
    canvas.toBlob((blob) => (blob ? download(blob, fileName + '.png') : fail()), 'image/png')
  }
  async function render() {
    if (!pcm || job.current) return
    player.stop()
    const task = new AbortController()
    job.current = task
    setBusy(true)
    setResult(undefined)
    setError('')
    setProgress(0)
    try {
      // На iOS аудиоконтекст для запасного режима открывается прямо в жесте.
      let context: AudioContext | undefined
      try {
        context = player.context()
        void context.resume().catch(() => {})
      } catch {
        /* Для WebCodecs контекст не нужен. */
      }
      const { renderClip } = await import('./clipVideo.ts')
      task.signal.throwIfAborted()
      const { blob, ext } = await renderClip({
        pcm,
        score,
        settings,
        signal: task.signal,
        context,
        progress: (value) => {
          if (job.current === task) setProgress(value)
        },
      })
      if (task.signal.aborted) return
      const name = fileName + '.' + ext
      setResult({ blob, name })
      download(blob, name)
    } catch (e) {
      if (task.signal.aborted) return
      const code = e instanceof DOMException ? e.name : ''
      setError(
        code === 'NotSupportedError'
          ? t(
              'This browser cannot encode video with sound. Try Chrome or save a PNG.',
              'Браузер не умеет записывать видео со звуком. Открой в Chrome или сохрани PNG.',
            )
          : code === 'InvalidStateError'
            ? t(
                'Recording paused in the background. Keep this tab open and try again.',
                'Запись прервалась. Попробуй ещё раз и оставь вкладку открытой.',
              )
            : t(
                'Could not render this clip. Try again or save the frame as PNG.',
                'Клип не собрался. Попробуй ещё раз или сохрани кадр в PNG.',
              ),
      )
    } finally {
      if (job.current === task) {
        job.current = null
        setBusy(false)
      }
    }
  }
  function cancel() {
    job.current?.abort()
    job.current = null
    setBusy(false)
  }
  const warning =
    error ||
    (score.silent
      ? t('No sound. Enable a voice with notes first.', 'В треке тишина. Включи партию с нотами.')
      : loaded && !pcm
        ? t(
            'Audio unavailable. Close the window and try again.',
            'Не удалось собрать звук. Закрой окно и попробуй снова.',
          )
        : player.failed
          ? t('Check your browser’s sound settings.', 'Проверь настройки звука в браузере.')
          : player.playing && !master
            ? t(
                'Preview muted. The exported video includes sound.',
                'Громкость на нуле. В файле звук останется.',
              )
            : '')
  return (
    <Modal heading={t('Music video', 'Музыкальный клип')} close={close}>
      <div className="clip">
        <div className="clip-station">
          <div className="clip-screen">
            <canvas
              aria-label={t('Video preview', 'Предпросмотр клипа')}
              ref={preview}
              width={(width * 2) / 3}
              height={(height * 2) / 3}
            />
          </div>
          <div className="clip-player">
            <button
              className="clip-toggle"
              disabled={!pcm || busy}
              onClick={player.toggle}
              aria-label={player.playing ? t('Pause preview', 'Пауза') : t('Play preview', 'Слушать клип')}
            >
              {player.playing ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
            <div className="clip-seek">
              <input
                type="range"
                min="0"
                max={score.seconds}
                step=".001"
                value={previewTime}
                disabled={busy}
                aria-label={t('Playhead', 'Позиция в клипе')}
                aria-valuetext={clipTime(previewTime)}
                style={{ '--progress': (100 * previewTime) / score.seconds + '%' } as CSSProperties}
                onChange={(e) => player.seek(e.currentTarget.valueAsNumber)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault()
                    player.seek(
                      Math.min(
                        score.seconds,
                        Math.max(0, previewTime + ((e.key === 'ArrowRight' ? 1 : -1) * 60) / score.bpm),
                      ),
                    )
                  }
                }}
              />
              <span>{clipTime(previewTime)}</span>
              <span>{clipTime(score.seconds)}</span>
            </div>
            <button
              className="clip-still"
              disabled={busy}
              onClick={snapshot}
              aria-label={t('Save frame as PNG', 'Сохранить кадр PNG')}
              title={t('Save frame as PNG', 'Сохранить кадр PNG')}
            >
              <Camera />
              PNG
            </button>
          </div>
        </div>
        <div className="clip-controls">
          <fieldset disabled={busy}>
            <legend>{t('Artwork', 'Стиль')}</legend>
            <div className="clip-styles">
              {styles.map((s) => (
                <button key={s} onClick={() => setStyle(s)} aria-pressed={style === s}>
                  <Sample {...{ style: s, score, pcm }} />
                  <span>{names[s]}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={busy}>
            <legend>
              {t('Frame', 'Кадр')}
              <small>
                {width} × {height}
              </small>
            </legend>
            <div className="clip-switch">
              {formats.map((f) => (
                <button key={f} onClick={() => setFormat(f)} aria-pressed={format === f}>
                  <i data-shape={f} />
                  {f}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="clip-credits">
            <label>
              {t('Title', 'Название')}
              <input
                maxLength={38}
                value={title}
                disabled={busy}
                placeholder="Pulsefold"
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
            <label>
              {t('Artist', 'Автор')}
              <input
                maxLength={30}
                value={artist}
                disabled={busy}
                placeholder={t('Optional', 'По желанию')}
                onChange={(e) => setArtist(e.target.value)}
              />
            </label>
          </div>
          <fieldset disabled={busy}>
            <legend>
              {arranged ? t('Song · bars', 'Трек · такты') : t('Loop · bars', 'Цикл · такты')}
              <small>
                {arranged ? currentBar + 1 + ' / ' + arranged + ' · ' : ''}
                {clipTime(score.seconds)}
              </small>
            </legend>
            {arranged ? (
              <div className="clip-bars" data-length={arranged}>
                {song.arrangement!.map((_item, i) => (
                  <button
                    key={i}
                    aria-label={t('Jump to bar ', 'К такту ') + (i + 1)}
                    aria-current={currentBar === i ? 'step' : undefined}
                    onClick={() => player.seek((i * 240) / song.bpm)}
                  >
                    {i + 1}
                  </button>
                ))}
              </div>
            ) : (
              <div className="clip-switch">
                {[1, 2, 4, 8].map((n) => (
                  <button key={n} onClick={() => setRepeats(n)} aria-pressed={repeats === n}>
                    {n}
                  </button>
                ))}
              </div>
            )}
          </fieldset>
          {warning && (
            <p role="alert" className="clip-alert">
              {warning}
            </p>
          )}
          <div className="clip-save" aria-live="polite">
            {busy ? (
              <div className="clip-progress">
                <button
                  className="primary"
                  onClick={cancel}
                  aria-label={t('Cancel rendering', 'Отменить сборку')}
                >
                  <Square fill="currentColor" />
                  {t('Cancel', 'Отмена')} <strong>{Math.floor(progress * 100)}%</strong>
                </button>
                <progress value={progress} max="1" aria-label={t('Rendering', 'Сборка клипа')} />
              </div>
            ) : result ? (
              <button className="primary" onClick={() => download(result.blob, result.name)}>
                <Check />
                {t('Download again', 'Скачать ещё раз')} · {result.name.split('.').pop()!.toUpperCase()}
              </button>
            ) : (
              <button className="primary" onClick={render} disabled={!pcm}>
                <Download />
                {!loaded && !score.silent
                  ? t('Mixing…', 'Собираю звук…')
                  : t('Download video', 'Скачать клип')}
              </button>
            )}
            <div className="clip-meta">
              <AudioLines /> {t('Stereo', 'Стерео')} · 48 kHz <Film /> 30 {t('fps', 'кадр/с')}
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
