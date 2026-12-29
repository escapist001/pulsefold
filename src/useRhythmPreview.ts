import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Engine } from './audio.ts'
import type { Bank, Song } from './types.ts'

export function useRhythmPreview(song: Song, row: number, bank: Bank, notes: number[], master: number) {
  const draft = useRef(song)
  const [engine] = useState(() => new Engine(() => draft.current))
  const [status, setStatus] = useState<'paused' | 'playing' | 'failed'>('paused')
  const [step, setStep] = useState(-1)
  const session = useRef<symbol | null>(null)
  const playing = status === 'playing'

  const dispose = useCallback(() => {
    session.current = null
    void engine.dispose().catch(() => {})
  }, [engine])
  useLayoutEffect(() => dispose, [dispose])

  useLayoutEffect(() => {
    // В проекте выбранную партию могут заглушать другие соло, смесь A/B
    // или маска такта. Временный микс не попадает в историю и автосохранение.
    draft.current = {
      ...song,
      arranged: false,
      morph: bank === 'a' ? 0 : 100,
      tracks: song.tracks.map((track, i) =>
        i === row
          ? { ...track, [bank]: notes, solo: true, muted: false }
          : { ...track, solo: false, muted: true },
      ),
    }
    // При смене инструмента убираем и уже поставленное в очередь эхо.
    // Следующие удары движок прочитает из черновика без перезапуска такта.
    engine.syncMix()
  }, [engine, song, row, bank, notes])
  useLayoutEffect(() => engine.setMaster(master / 100), [engine, master])

  useLayoutEffect(() => {
    if (!playing) return
    let frame: number
    function tick() {
      setStep(Math.floor(engine.position()))
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [engine, playing])

  function toggle() {
    if (session.current) {
      session.current = null
      engine.stop()
      setStatus('paused')
      setStep(-1)
      return
    }
    // Разрешение на звук может прийти уже после закрытия или нового запуска.
    const token = Symbol()
    session.current = token
    setStatus('playing')
    void engine.start().catch(() => {
      if (session.current !== token) return
      dispose()
      setStatus('failed')
      setStep(-1)
    })
  }

  function audition(interval: number) {
    if (!session.current) void engine.preview(row, interval).catch(() => setStatus('failed'))
  }
  return { playing, toggle, step, audition, failed: status === 'failed' }
}
