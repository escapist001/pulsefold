import type { Song } from './types.ts'
import { decodeSong, encodeSong } from './model.ts'

export const shelfKey = 'pulsefold.shelf.v1'
export const maxBackupBytes = 2 * 1024 * 1024
export type FileKind = 'project' | 'library'

// Сохраняем формат старой полки. Проект и резервная копия используют тот же
// кодек, что и QR, так что при переносе не теряются акценты, замки и партитура.
function songsIn(value: unknown): Song[] {
  if (!Array.isArray(value)) throw new Error('Invalid song list')
  return value.map((encoded) => {
    const song = decodeSong(encoded)
    if (!song) throw new Error('Invalid score')
    return song
  })
}

export function songWithName(song: Song, input: string) {
  const name = input.trim()
  if (!name || Array.from(name).length > 48) return null
  const validated = decodeSong(encodeSong({ ...song, name }))
  return validated?.name === name ? validated : null
}

export function distinctSongs(songs: Song[]) {
  // Две версии с одинаковым названием могут звучать по-разному.
  const seen = new Set<string>()
  return songs.filter((song) => {
    const key = encodeSong(song)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

export function projectFile(kind: FileKind, songs: Song[]) {
  if (!songs.length || (kind === 'project' && songs.length !== 1)) throw new Error('Empty or invalid project')
  return JSON.stringify({
    format: 'pulsefold',
    version: 1,
    kind,
    songs: distinctSongs(songs).map(encodeSong),
  })
}

export function parseFile(text: string): { kind: FileKind; songs: Song[] } {
  if (text.length > maxBackupBytes) throw new Error('File too large')
  const data = JSON.parse(text)
  if (
    data?.format !== 'pulsefold' ||
    data.version !== 1 ||
    (data.kind !== 'project' && data.kind !== 'library') ||
    !Array.isArray(data.songs) ||
    !data.songs.length ||
    (data.kind === 'project' && data.songs.length !== 1)
  )
    throw new Error('Unsupported file')
  // Отклоняем всю копию при ошибке, чтобы не выдать частичный импорт за успешный.
  return { kind: data.kind, songs: distinctSongs(songsIn(data.songs)) }
}

export type Shelf = { raw: string | null; songs: Song[]; blocked: boolean }
export function readShelf(): Shelf {
  try {
    const raw = localStorage.getItem(shelfKey)
    return { raw, songs: songsIn(JSON.parse(raw ?? '[]')), blocked: false }
  } catch {
    // Не затираем повреждённую или недоступную библиотеку пустой.
    return { raw: null, songs: [], blocked: true }
  }
}

export function writeShelf(source: Shelf, songs: Song[]): Shelf | 'changed' | 'unavailable' | 'full' {
  if (source.blocked) return 'unavailable'
  try {
    if (localStorage.getItem(shelfKey) !== source.raw) return 'changed'
    const raw = JSON.stringify(songs.map(encodeSong))
    // Любая библиотека должна помещаться в файл резервной копии вместе с черновиком.
    if (raw.length + 1024 > maxBackupBytes) return 'full'
    localStorage.setItem(shelfKey, raw)
    return { raw, songs, blocked: false }
  } catch {
    return 'unavailable'
  }
}
