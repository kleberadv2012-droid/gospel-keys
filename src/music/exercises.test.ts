import { describe, expect, it } from 'vitest'
import { buildExercise, fastestChords, EXERCISES } from './exercises'
import { CIRCLE_OF_FOURTHS, keyLabel, pc, pcOf, spell } from './theory'

const names = (id: string, key: number) => buildExercise(id, key).steps.map((s) => s.notes.map((n) => n.name).join(' '))
const labels = (id: string, key: number) => buildExercise(id, key).steps.map((s) => s.label)

describe('teoria', () => {
  it('ciclo de quartas passa pelas 12 tonalidades', () => {
    expect(CIRCLE_OF_FOURTHS.map((k) => keyLabel(k, 'major')).join(' ')).toBe('C F Bb Eb Ab Db Gb B E A D G')
    expect(new Set(CIRCLE_OF_FOURTHS).size).toBe(12)
  })
  it('grafia', () => {
    expect(spell('Db', '#1')).toBe('D')
    expect(spell('E', '7')).toBe('D#')
    expect(spell('Ab', 'b3')).toBe('Cb')
    expect(spell('Gb', 'b2')).toBe('G') // Abb simplificado
  })
})

describe('conteúdo em C', () => {
  it('rootless A e B', () => {
    expect(names('251-rootless-a', 0)).toEqual(['F A C E', 'F A B E', 'E G B D'])
    expect(names('251-rootless-b', 0)).toEqual(['C E F A', 'B E F A', 'B D E G'])
    expect(labels('251-rootless-a', 0)).toEqual(['Dm7(9)', 'G7(9,13)', 'C7M(9)'])
  })
  it('gospel', () => {
    expect(names('251-gospel-9-13', 0)).toEqual(['D A E F A C', 'G F E A B', 'C G D E G B'])
    expect(names('251-gospel-alt', 0)).toEqual(['D C F A E', 'G F Ab B E', 'C G E A D'])
  })
  it('passing chords', () => {
    expect(names('pass-sharp1', 0)).toEqual(['C C E G B D', 'C# C# E G Bb C#', 'D D F A C E'])
    expect(names('pass-sharp4', 0)).toEqual(['F F A C E G', 'F# F# A C Eb F#', 'G G G C E G'])
    expect(names('pass-tritone', 0)).toEqual(['D D F A C E', 'G G F A B E', 'Db Db F Ab B Eb', 'C C E G B D'])
    expect(names('pass-iv-minor', 0)).toEqual(['F F A C E G', 'F F Ab C D G', 'C C G C D E'])
  })
  it('temas novos', () => {
    expect(names('drop2-7m', 0)).toEqual(['G C E B', 'B E G C', 'C G B E', 'E B C G'])
    expect(names('drop2-251', 0)).toEqual(['C F A E', 'B F A E', 'B E G D'])
    expect(names('modo-locrio', 0).slice(0, 8).join(' ')).toBe('C Db Eb F Gb Ab Bb C')
    expect(names('modo-lidio', 5).slice(0, 8).join(' ')).toBe('F G A B C D E F')
    expect(names('imp-b9', 0).join(' ')).toBe('D E F A C A F D B D F Ab G F D F E')
    expect(names('rea-secundarias', 0)[1]).toBe('E E G# B D F')
    expect(names('upper-vi', 0)[1]).toBe('B F Ab B E')
    for (let k = 0; k < 12; k++) {
      expect(new Set(buildExercise('rea-nota-fixa', k).steps.map((s) => Math.max(...s.notes.map((n) => n.midi)))).size).toBe(1)
    }
    expect(new Set(EXERCISES.map((e) => e.id)).size).toBe(EXERCISES.length)
  })
  it('toda escala sobe e desce duas oitavas completas, em todos os tons', () => {
    const scales = EXERCISES.filter((e) => e.formula.includes('subindo e descendo'))
    expect(scales).toHaveLength(11)
    expect(scales.every((e) => e.scale)).toBe(true)
    for (const e of scales) for (let k = 0; k < 12; k++) {
      const m = buildExercise(e.id, k).steps.map((s) => s.notes[0].midi)
      const top = (m.length - 1) / 2
      expect([m[0] % 12, m[top] - m[0], m[m.length - 1]], e.id).toEqual([k, 24, m[0]])
      expect(m.slice(top).reverse()).toEqual(m.slice(0, top + 1))
    }
  })
  it('blues maior', () => {
    const names = (k: number) => buildExercise('run-blues-major', k).steps.slice(0, 13).map((s) => s.label).join(' ')
    expect(names(0)).toBe('C D D# E G A C D D# E G A C')
    for (let k = 0; k < 12; k++) expect(buildExercise('run-blues-major', k).steps.slice(0, 7).map((s, _, a) => s.notes[0].midi - a[0].notes[0].midi)).toEqual([0, 2, 3, 4, 7, 9, 12])
  })
  it('runs', () => {
    expect(names('run-blues', 0).slice(0, 9).join(' ')).toBe('C Eb F Gb G Bb C Eb F')
    expect(names('run-65321', 0).join(' ')).toBe('A G E D C A G E D C')
  })
})

describe('todas as tonalidades', () => {
  for (const ex of EXERCISES) {
    it(ex.id, () => {
      const inC = buildExercise(ex.id, 0)
      for (let key = 0; key < 12; key++) {
        const b = buildExercise(ex.id, key)
        expect(b.beats % 4).toBe(0)
        const lastOnset = b.steps[b.steps.length - 1].beat
        // Sobra no fim: a repetição precisa ser avaliada antes de a próxima começar.
        expect(b.beats - lastOnset).toBeGreaterThanOrEqual(2)
        b.steps.forEach((s, i) => {
          const midi = s.notes.map((n) => n.midi)
          expect(new Set(midi).size).toBe(midi.length)
          for (const n of s.notes) {
            // Cabe num teclado de 61 teclas (C2–C7).
            expect(n.midi).toBeGreaterThanOrEqual(36)
            expect(n.midi).toBeLessThanOrEqual(96)
            expect(pcOf(n.name)).toBe(pc(n.midi))
          }
          // Mesma música, só transposta.
          expect(s.notes.map((n) => pc(n.midi - key))).toEqual(inC.steps[i].notes.map((n) => pc(n.midi)))
        })
      }
    })
  }
})

describe('figuras', () => {
  it('frase muda de velocidade; acorde muda o ritmo das trocas', () => {
    const on = (id: string, f: 1 | 2 | 4) => buildExercise(id, 0, f).steps.map((s) => s.beat)
    expect(on('run-65321', 1)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
    expect(on('run-65321', 4).slice(0, 5)).toEqual([0, 0.25, 0.5, 0.75, 1])
    expect(on('251-rootless-a', 1)).toEqual([0, 1, 2])
    expect(on('251-rootless-a', 2)).toEqual([0, .5, 1])
    expect(on('251-rootless-a', 4)).toEqual([0, 1 / 3, 2 / 3])
    expect(on('pass-tritone', 4)).toEqual([0, .25, .5, .75])
    expect(on('campo-tetrades', 1)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    expect([fastestChords('251-rootless-a'), fastestChords('campo-tetrades'), fastestChords('run-blues'), fastestChords('imp-livre-251')]).toEqual([3, 4, null, null])
    expect(on('imp-guias', 1)).toEqual([0, 1, 2, 3, 4, 5])
    expect(buildExercise('imp-livre-251', 0, 4).steps).toHaveLength(4)
  })
  it('todos os exercícios, em todas as figuras: compassos inteiros, ataques na grade e mesmas notas', () => {
    for (const e of EXERCISES) for (const f of [1, 2, 4] as const) {
      const b = buildExercise(e.id, 0, f), last = b.steps[b.steps.length - 1]
      expect(b.beats % 4).toBe(0)
      expect(b.beats - last.beat, e.id).toBeGreaterThanOrEqual(2)
      b.steps.forEach((s, i) => {
        expect(Math.abs(s.beat * (b.perBeat ?? f) - Math.round(s.beat * (b.perBeat ?? f))), e.id).toBeLessThan(1e-9)
        if (i) expect(s.beat).toBeGreaterThan(b.steps[i - 1].beat)
      })
      const uniq = (x: typeof b) => [...new Set(x.steps.map((s) => s.label + s.notes.map((n) => n.midi)))].join()
      expect(uniq(b)).toBe(uniq(buildExercise(e.id, 0)))
    }
  })
})
