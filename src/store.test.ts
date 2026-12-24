import { beforeAll, describe, expect, it, vi } from 'vitest'
import { parseMidi } from './midi/midi'

type Store = typeof import('./store')
const mem = new Map<string, string>()
const open = async (): Promise<Store> => { vi.resetModules(); return import('./store') }

beforeAll(() => {
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v) })
  vi.stubGlobal('window', { addEventListener() {} })
})

describe('armazenamento', () => {
  it('histórico sobrevive a reabrir; melhor BPM nunca regride', async () => {
    let s = await open()
    s.recordBest('run-blues', 5, 88, 0)
    s.recordBest('run-blues', 5, 80, 0)
    s.addPractice('run-blues', 30)
    s.addPractice('run-blues', 12.5)
    s = await open()
    expect(s.getData().best['run-blues']['5:0'].bpm).toBe(88)
    expect(s.getData().practice[s.dayKey()]['run-blues']).toBe(42.5)
    expect(s.startBpmFor(s.getData(), 'run-blues', 5)).toBe(88)
    expect(s.startBpmFor(s.getData(), 'run-blues', 0)).toBe(70)
    s.updateSettings({ startFromBest: false })
    expect(s.startBpmFor(s.getData(), 'run-blues', 5)).toBe(70)
  })
  it('BPM antigo, sem figura, vai para a figura em que foi tocado; cada figura tem o seu', async () => {
    mem.set('gospel-keys:v1', '{"best":{"run-blues":{"5":{"bpm":96}},"251-rootless-a":{"0":{"bpm":80}}}}')
    const s = await open()
    expect(s.getData().best).toMatchObject({ 'run-blues': { '5:2': { bpm: 96 } }, '251-rootless-a': { '0:1': { bpm: 80 } } })
    expect(s.startBpmFor(s.getData(), 'run-blues', 5)).toBe(70)
    s.updateExercise('run-blues', { figure: 2 })
    expect(s.startBpmFor(s.getData(), 'run-blues', 5)).toBe(96)
    mem.clear()
  })
  it('rotina: exercício repetido continua o ciclo', async () => {
    const s = await open()
    s.updateRoutine([{ id: '1', exerciseId: 'run-blues', minutes: 3 }, { id: '2', exerciseId: 'run-blues', minutes: 2 }])
    expect(s.routinePlan(s.getData()).map((p) => [p.key, p.totalSeconds])).toEqual([[0, 180], [3, 120]])
  })
  it('backup: leva os dados, fica com o maior valor e não duplica', async () => {
    mem.clear()
    let s = await open()
    s.recordBest('run-blues', 0, 90, 0); s.recordBest('run-blues', 5, 70, 0); s.addPractice('run-blues', 100)
    const file = s.exportData()
    mem.clear()
    s = await open()
    s.recordBest('run-blues', 5, 80, 0); s.addPractice('run-blues', 30)
    s.importData(file); s.importData(file)
    expect([0, 5].map((k) => s.getData().best['run-blues'][`${k}:0`].bpm)).toEqual([90, 80])
    expect(s.getData().practice[s.dayKey()]['run-blues']).toBe(100)
    const before = mem.get('gospel-keys:v1')
    expect(() => s.importData('{"a":1}')).toThrow()
    expect(() => s.importData('oi')).toThrow()
    expect(mem.get('gospel-keys:v1')).toBe(before)
    s.importData('{"app":"gospel-keys","best":{"run-blues":{"0":{"bpm":{}},"99":{"bpm":300}}},"practice":{"x":{"run-blues":9}}}')
    expect(Object.keys(s.getData().best['run-blues']).sort()).toEqual(['0:0', '5:0'])
  })
  it('dados corrompidos não derrubam o app e são guardados à parte', async () => {
    mem.set('gospel-keys:v1', '{oops')
    const s = await open()
    expect(s.getData().settings.toleranceMs).toBe(60)
    expect(mem.get('gospel-keys:v1:corrompido')).toBe('{oops')
  })
})

it('lê mensagens MIDI (velocity 0 = soltar)', () => {
  expect(parseMidi([0x93, 60, 127])).toEqual({ type: 'on', midi: 60 })
  expect(parseMidi([0x90, 60, 0])).toEqual({ type: 'off', midi: 60 })
  expect(parseMidi([0xb0, 64, 127])).toBeNull()
  expect(parseMidi([0xf8])).toBeNull()
})
