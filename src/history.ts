import type { Song } from './types.ts'

// Одна проводка по клавишам или фейдеру — одно действие в истории.
// Снимки неизменяемые, общие дорожки между ними не копируются.
export function createHistory(initial: Song) {
  let current = initial
  const past: Song[] = [],
    future: Song[] = []
  let start: Song | undefined
  function commit(old: Song) {
    if (old === current) return
    past.push(old)
    if (past.length > 100) past.shift()
    future.length = 0
  }
  function finish() {
    if (start) commit(start)
    start = undefined
  }
  return {
    get song() {
      return current
    },
    get canUndo() {
      return past.length > 0
    },
    get canRedo() {
      return future.length > 0
    },
    begin() {
      finish()
      start = current
    },
    finish,
    cancel() {
      if (start) current = start
      start = undefined
    },
    set(song: Song) {
      const previous = current
      current = song
      if (!start) commit(previous)
    },
    undo() {
      finish()
      if (past.length) {
        future.push(current)
        current = past.pop()!
      }
    },
    redo() {
      finish()
      if (future.length) {
        past.push(current)
        current = future.pop()!
      }
    },
  }
}
export type Gesture = { begin: () => void; finish: () => void; cancel: () => void }
