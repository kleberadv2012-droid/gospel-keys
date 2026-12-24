import { afterEach, describe, expect, it } from 'vitest'
import { addNote, buildCustom, parseCustom, parseVideoUrl, toExercise, transposeLabel, type CustomExercise, type CustomStep } from './custom'
import { buildExercise, setCustomExercises, themes } from './exercises'
import { pc, pcOf } from './theory'

const ex = (p: Partial<CustomExercise> = {}): CustomExercise => ({
  id: 'meu-1', title: 'Teste', url: '', theme: '', mode: 'major', tonic: 0, bpm: 70, split: 60,
  steps: [{ midis: [38, 53, 57, 60, 64], beats: 2, label: 'Dm7(9)' }, { midis: [], beats: 1, label: '' }, { midis: [67], beats: 0.5, label: '' }], ...p,
})
afterEach(() => setCustomExercises([]))

describe('exercícios do usuário', () => {
  it('entram no tema escolhido, de fábrica ou novo', () => {
    setCustomExercises([toExercise(ex({ theme: 'drop 2' })), toExercise(ex({ id: 'meu-2', theme: 'Salmos' })), toExercise(ex({ id: 'meu-3' }))])
    const at = (id: string) => themes().filter((t) => t.items.some((e) => e.id === id)).map((t) => t.title)
    expect([at('meu-1'), at('meu-2'), at('meu-3')]).toEqual([['Drop 2'], ['Salmos'], ['Meus exercícios']])
    expect(parseCustom({ id: 'x', title: 'antigo', steps: [] })!.theme).toBe('')
  })

  it('só aceita links do YouTube e do Instagram', () => {
    expect(parseVideoUrl('youtu.be/abc?t=42')).toBe('https://youtu.be/abc?t=42')
    expect(parseVideoUrl(' https://www.instagram.com/reel/XYZ/ ')).toBe('https://www.instagram.com/reel/XYZ/')
    expect(parseVideoUrl('https://m.youtube.com/watch?v=a')).toBeTruthy()
    for (const bad of ['', 'aula de piano', 'javascript:alert(1)//youtube.com', 'https://youtube.com.golpe.net/x', 'https://notyoutube.com/x']) expect(parseVideoUrl(bad)).toBeNull()
  })
  it('agrupa acordes e separa notas em sequência, mesmo ligadas', () => {
    let s: CustomStep[] = []
    let last: number | null = null
    for (const [m, t] of [[64, 1000], [60, 1015], [67, 1060], [72, 1400], [74, 1600]]) { s = addNote(s, m, t, last, 1); last = t }
    expect(s.map((x) => x.midis)).toEqual([[60, 64, 67], [72], [74]])
  })
  it('transpõe notas e cifras para as 12 tonalidades, na região do teclado', () => {
    const c = ex()
    for (let k = 0; k < 12; k++) {
      const b = buildCustom(c, k)
      b.steps[0].notes.forEach((n, i) => {
        expect(pc(n.midi - c.steps[0].midis[i])).toBe(k)
        expect(pcOf(n.name)).toBe(pc(n.midi))
        expect(n.midi).toBeGreaterThanOrEqual(36)
        expect(n.midi).toBeLessThanOrEqual(96)
      })
      expect(b.beats % 4).toBe(0)
      expect(b.beats - b.steps.at(-1)!.beat).toBeGreaterThanOrEqual(2)
    }
    expect(buildCustom(c, 5).steps[0].label).toBe('Gm7(9)')
    expect(buildCustom(c, 0).steps.map((s) => s.beat)).toEqual([0, 3])
    expect(buildCustom(c, 0).steps[0].notes.map((n) => n.hand).join('')).toBe('LLLRR')
  })
  it('cifras', () => {
    expect(transposeLabel('F#dim7', 'C', 'Bb')).toBe('Edim7')
    expect(transposeLabel('C/G', 'C', 'Eb')).toBe('Eb/Bb')
    expect(transposeLabel('Bb7(13)', 'F', 'C')).toBe('F7(13)')
    expect(transposeLabel('Entrada', 'C', 'F')).toBe('Entrada')
    expect(transposeLabel('Fim', 'C', 'F')).toBe('Fim')
  })
  it('entra no catálogo e editar invalida o que estava em cache', () => {
    setCustomExercises([toExercise(ex())])
    expect(buildExercise('meu-1', 0).steps).toHaveLength(2)
    setCustomExercises([toExercise(ex({ steps: [{ midis: [60], beats: 1, label: '' }] }))])
    expect(buildExercise('meu-1', 0).steps).toHaveLength(1)
  })
  it('descarta lixo ao carregar', () => {
    expect(parseCustom(null)).toBeNull()
    expect(parseCustom({ id: 'a' })).toBeNull()
    const c = parseCustom({ ...ex(), url: 'javascript:alert(1)', tonic: 99, steps: [{ midis: [], beats: 1 }, { midis: [60, 'x'], beats: 1 }, { midis: [60], beats: 77 }] })!
    expect(c).toMatchObject({ url: '', tonic: 0, steps: [{ midis: [60], beats: 1, label: '' }] })
  })
})
