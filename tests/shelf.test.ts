import { test } from 'node:test'
import assert from 'node:assert/strict'
import { presets, encodeSong } from '../src/model.ts'
import {
  distinctSongs,
  parseFile,
  projectFile,
  songWithName,
  maxBackupBytes,
  readShelf,
  writeShelf,
} from '../src/shelf.ts'

const track = {
  ...presets[2],
  name: 'Лунное море',
  arranged: true,
  arrangement: Array.from({ length: 16 }, (_, i) => ({ mask: i * 2, morph: i * 6 })),
}

test('project files preserve all bars, the loop view, and both patterns', () => {
  for (const song of [presets[0], track, { ...track, arranged: false }]) {
    const file = projectFile('project', [song])
    assert.deepEqual(parseFile(file), { kind: 'project', songs: [song] })
  }
})

test('backups deduplicate exact matches but retain variations with the same title', () => {
  const slower = { ...track, bpm: 100 }
  const items = [track, slower, { ...track }, presets[1]]
  const file = projectFile('library', items)
  assert.deepEqual(parseFile(file).songs, [track, slower, presets[1]])
  assert.deepEqual(distinctSongs(items), [track, slower, presets[1]])
})

test('invalid scores or unsupported versions reject the whole import', () => {
  const file = { format: 'pulsefold', kind: 'library', version: 1, songs: [encodeSong(track)] }
  for (const item of [
    null,
    {},
    { ...file, format: 'other' },
    { ...file, version: 2 },
    { ...file, songs: [] },
    { ...file, songs: [...file.songs, 'bad'] },
    { ...file, kind: 'project', songs: file.songs.concat(file.songs) },
  ]) {
    assert.throws(() => parseFile(JSON.stringify(item)))
  }
  assert.throws(() => parseFile(' '.repeat(maxBackupBytes) + JSON.stringify(file)))
  assert.throws(() => projectFile('project', [track, track]))
})

test('a renamed score remains shareable and the original stays intact', () => {
  assert.equal(songWithName(track, '  Пульс 🌒  ')?.name, 'Пульс 🌒')
  assert.equal(songWithName(track, '✨'.repeat(48))?.name, '✨'.repeat(48))
  for (const name of ['  ', 'x'.repeat(49), 'bad<tape>', 'q\u202ew', 'x\ud800'])
    assert.equal(songWithName(track, name), null)
  assert.equal(track.name, 'Лунное море')
})

test('legacy local scores remain readable and stale writes cannot lose newer versions', () => {
  let raw = JSON.stringify([encodeSong(presets[0]), encodeSong(track)])
  const storage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: () => raw,
      setItem: (_: string, s: string) => {
        raw = s
      },
    },
  })
  try {
    const original = readShelf()
    assert.deepEqual(original.songs, [presets[0], track])
    const current = writeShelf(original, [track])
    assert.equal(typeof current, 'object')
    assert.equal(writeShelf(original, []), 'changed')
    assert.equal(raw, JSON.stringify([encodeSong(track)]))
    raw = 'broken'
    assert.equal(writeShelf(readShelf(), []), 'unavailable')
    assert.equal(raw, 'broken')
  } finally {
    if (storage) Object.defineProperty(globalThis, 'localStorage', storage)
    else Reflect.deleteProperty(globalThis, 'localStorage')
  }
})
