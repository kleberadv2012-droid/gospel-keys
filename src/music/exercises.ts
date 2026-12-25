import { buildChords, buildRun, c, oct, rootless, upAndDown, type BuiltExercise, type ChordSpec, type Exercise, type StepSpec } from './builders'
import { applyFigure, isPhrase, type Figure } from './figures'
import { THEMED } from './themed'
import { pc } from './theory'

export type { BuiltExercise, Exercise, ExNote, ExStep, Hand } from './builders'

/** Na ordem em que aparecem no menu. */
export const MODULES: Record<number, string> = {
  1: 'Voicings 2-5-1',
  2: 'Passing chords',
  3: 'Runs',
  4: 'Shout / drive',
  6: 'Campo harmônico e inversões',
  7: 'Drop 2',
  8: 'Modos gregos',
  9: 'Improvisação',
  10: 'Hammond',
  11: 'Rearmonização',
  12: 'Upper structures',
}
export const OWN_THEME = 'Meus exercícios'

/* ------------------------------------------------------------------ */
/* Módulo 4: padrões rítmicos                                           */
/* ------------------------------------------------------------------ */

function driveI_IV(): StepSpec[] {
  const I = c('1', '7'), IV = c('4', '7')
  const out: StepSpec[] = []
  const bars: [ChordSpec, number, string[]][] = [
    [I, 0, ['5', 'b7', '1', '3']],
    [IV, 5, ['1', '3', '5', 'b7']],
    [I, 0, ['5', 'b7', '1', '3']],
  ]
  bars.forEach(([chord, at, rh], bar) => {
    for (let e = 0; e < 8; e++) {
      const beat = bar * 4 + e / 2
      out.push({
        beat, dur: 0.5, chord,
        lh: { at: at + (e % 2 ? 12 : 0), v: ['1'] },
        // Direita: 1, "e" do 2 e 4 — a antecipação que empurra o groove.
        rh: e === 0 || e === 3 || e === 6 ? rh : undefined,
      })
    }
  })
  out.push({ beat: 12, dur: 1, chord: I, lh: { at: 0, v: oct }, rh: ['5', 'b7', '1', '3'] })
  out.push({ beat: 13, dur: 1, chord: I, lh: { at: 0, v: oct }, rh: ['5', 'b7', '1', '3'] })
  return out
}

function shoutWalk(): StepSpec[] {
  const I = c('1', ''), I3 = c('1', '', '3'), IV = c('4', ''), sIV = c('#4', 'dim'), I5 = c('1', '', '5'), V = c('5', '7')
  const walk: [ChordSpec, number, string, string[]][] = [
    [I, 0, '1', ['5', '1', '3']],
    [I3, 4, '3', ['5', '1', '3']],
    [IV, 5, '1', ['3', '5', '1']],
    [sIV, 6, '1', ['b3', 'b5', '1']],
    [I5, 7, '5', ['5', '1', '3']],
    [V, 7, '1', ['b7', '1', '3']],
  ]
  const out: StepSpec[] = []
  walk.forEach(([chord, at, bass, rh], i) => {
    out.push({ beat: i, dur: 0.5, chord, lh: { at, v: [bass, bass] } })
    out.push({ beat: i + 0.5, dur: 0.5, chord, rh })
  })
  out.push({ beat: 6, dur: 1, chord: I, lh: { at: 0, v: oct }, rh: ['3', '5', '1'] })
  return out
}

function shoutTurnaround(): StepSpec[] {
  const seq: [ChordSpec, number, string, string[]][] = [
    [c('4', ''), 5, '1', ['3', '5', '1']],
    [c('#4', 'dim'), 6, '1', ['b3', 'b5', '1']],
    [c('1', '', '5'), 7, '5', ['5', '1', '3']],
    [c('6', '7'), 9, '1', ['b7', '1', '3']],
    [c('2', '7'), 2, '1', ['3', '5', 'b7']],
    [c('5', '7'), 7, '1', ['b7', '1', '3']],
  ]
  const out: StepSpec[] = []
  seq.forEach(([chord, at, bass, rh], i) => {
    for (const k of [0, 1]) {
      out.push({ beat: i * 2 + k, dur: 0.5, chord, lh: { at, v: [bass, bass] } })
      out.push({ beat: i * 2 + k + 0.5, dur: 0.5, chord, rh })
    }
  })
  out.push({ beat: 12, dur: 2, chord: c('1', ''), lh: { at: 0, v: oct }, rh: ['3', '5', '1'] })
  return out
}

/* ------------------------------------------------------------------ */
/* Catálogo                                                            */
/* ------------------------------------------------------------------ */

const ii9 = c('2', 'm7(9)'), V13 = c('5', '7(9,13)'), I9 = c('1', '7M(9)')

export const EXERCISES: Exercise[] = [
  {
    id: '251-rootless-a', module: 1, mode: 'major', defaultBpm: 60,
    title: 'Rootless tipo A', formula: 'IIm7(9) – V7(9,13) – I7M(9)',
    hint: 'Mão esquerda. Começa na 3ª do IIm: 3-5-7-9. A fundamental fica para o baixista.',
    build: rootless([[ii9, ['b3', '5', 'b7', '9']], [V13, ['b7', '9', '3', '13']], [I9, ['3', '5', '7', '9']]]),
  },
  {
    id: '251-rootless-b', module: 1, mode: 'major', defaultBpm: 60,
    title: 'Rootless tipo B', formula: 'IIm7(9) – V7(9,13) – I7M(9)',
    hint: 'Mão esquerda. Começa na 7ª do IIm: 7-9-3-5. A fundamental fica para o baixista.',
    build: rootless([[ii9, ['b7', '9', 'b3', '5']], [V13, ['3', '13', 'b7', '9']], [I9, ['7', '9', '3', '5']]]),
  },
  {
    id: '251-gospel-9-13', module: 1, mode: 'major', defaultBpm: 60,
    title: 'Gospel com 9 e 13', formula: 'IIm7(9) – V7(9,13) – I7M(9)',
    hint: 'Duas mãos. Base aberta na esquerda, 9ª e 13ª na direita quase sem sair do lugar.',
    build: buildChords([
      { beat: 0, dur: 2, chord: ii9, lh: { at: 2, v: ['1', '5'] }, rh: ['9', 'b3', '5', 'b7'] },
      { beat: 2, dur: 2, chord: V13, lh: { at: -5, v: ['1', 'b7'] }, rh: ['13', '9', '3'] },
      { beat: 4, dur: 4, chord: I9, lh: { at: 0, v: ['1', '5'] }, rh: ['9', '3', '5', '7'] },
    ], 8, { loL: 40 }),
  },
  {
    id: '251-gospel-alt', module: 1, mode: 'major', defaultBpm: 60,
    title: 'Gospel com b9 e 13', formula: 'IIm7(9) – V7(b9,13) – I6(9)',
    hint: 'Duas mãos. O V7 leva b9 com 13; a resolução é em quartas (3-6-9).',
    build: buildChords([
      { beat: 0, dur: 2, chord: ii9, lh: { at: 2, v: ['1', 'b7'] }, rh: ['b3', '5', '9'] },
      { beat: 2, dur: 2, chord: c('5', '7(b9,13)'), lh: { at: -5, v: ['1', 'b7'] }, rh: ['b9', '3', '13'] },
      { beat: 4, dur: 4, chord: c('1', '6(9)'), lh: { at: 0, v: ['1', '5'] }, rh: ['3', '6', '9'] },
    ], 8, { loL: 40 }),
  },
  {
    id: 'pass-sharp1', module: 2, mode: 'major', defaultBpm: 66,
    title: 'I – #Idim – IIm7', formula: 'I7M(9) – #Idim7 – IIm7(9)',
    hint: 'Baixo cromático em oitavas. A direita move uma ou duas vozes por vez.',
    build: buildChords([
      { beat: 0, dur: 2, chord: I9, lh: { at: 0, v: oct }, rh: ['3', '5', '7', '9'] },
      { beat: 2, dur: 2, chord: c('#1', 'dim7'), lh: { at: 1, v: oct }, rh: ['b3', 'b5', 'bb7', '1'] },
      { beat: 4, dur: 4, chord: ii9, lh: { at: 2, v: oct }, rh: ['b3', '5', 'b7', '9'] },
    ], 8),
  },
  {
    id: 'pass-sharp4', module: 2, mode: 'major', defaultBpm: 66,
    title: 'IV – #IVdim – I/5', formula: 'IV7M(9) – #IVdim7 – I/5',
    hint: 'A subida clássica para o refrão. Baixo 4-#4-5 em oitavas.',
    build: buildChords([
      { beat: 0, dur: 2, chord: c('4', '7M(9)'), lh: { at: 5, v: oct }, rh: ['3', '5', '7', '9'] },
      { beat: 2, dur: 2, chord: c('#4', 'dim7'), lh: { at: 6, v: oct }, rh: ['b3', 'b5', 'bb7', '1'] },
      { beat: 4, dur: 4, chord: c('1', '', '5'), lh: { at: 7, v: ['5', '5'] }, rh: ['5', '1', '3', '5'] },
    ], 8),
  },
  {
    id: 'pass-tritone', module: 2, mode: 'major', defaultBpm: 60,
    title: 'Substituição de trítono', formula: 'IIm7(9) – V7(9,13) – bII7(9) – I7M(9)',
    hint: 'O V7 vira bII7 sem mudar o trítono: o baixo desce meio tom até o I.',
    build: buildChords([
      { beat: 0, dur: 2, chord: ii9, lh: { at: 2, v: oct }, rh: ['b3', '5', 'b7', '9'] },
      { beat: 2, dur: 1, chord: V13, lh: { at: 7, v: oct }, rh: ['b7', '9', '3', '13'] },
      { beat: 3, dur: 1, chord: c('b2', '7(9)'), lh: { at: 1, v: oct }, rh: ['3', '5', 'b7', '9'] },
      { beat: 4, dur: 4, chord: I9, lh: { at: 0, v: oct }, rh: ['3', '5', '7', '9'] },
    ], 8),
  },
  {
    id: 'pass-iv-minor', module: 2, mode: 'major', defaultBpm: 66,
    title: 'Cadência IV – iv – I', formula: 'IV7M(9) – IVm6(9) – I(9)',
    hint: 'A 6ª do IV desce para b6 e depois para 5: ouça essa voz.',
    build: buildChords([
      { beat: 0, dur: 2, chord: c('4', '7M(9)'), lh: { at: 5, v: oct }, rh: ['3', '5', '7', '9'] },
      { beat: 2, dur: 2, chord: c('4', 'm6(9)'), lh: { at: 5, v: oct }, rh: ['b3', '5', '6', '9'] },
      { beat: 4, dur: 4, chord: c('1', '(9)'), lh: { at: 0, v: oct }, rh: ['5', '1', '9', '3'] },
    ], 8),
  },
  {
    id: 'run-penta-major', scale: true, module: 3, mode: 'major', defaultBpm: 70,
    title: 'Pentatônica maior', formula: '1-2-3-5-6, duas oitavas subindo e descendo',
    hint: 'Mão direita. A última nota fecha na tônica.',
    build: buildRun(upAndDown(['1', '2', '3', '5', '6'], 2), 12, 'major', { lo: 57 }),
  },
  {
    id: 'run-penta-minor', scale: true, module: 3, mode: 'minor', defaultBpm: 70,
    title: 'Pentatônica menor', formula: '1-b3-4-5-b7, duas oitavas subindo e descendo',
    hint: 'Mão direita.',
    build: buildRun(upAndDown(['1', 'b3', '4', '5', 'b7'], 2), 12, 'minor', { lo: 57 }),
  },
  {
    id: 'run-blues', scale: true, module: 3, mode: 'minor', defaultBpm: 70,
    title: 'Escala blues', formula: '1-b3-4-b5-5-b7, duas oitavas subindo e descendo',
    hint: 'Mão direita. A b5 é passagem: não acentue.',
    build: buildRun(upAndDown(['1', 'b3', '4', 'b5', '5', 'b7'], 2), 16, 'minor', { lo: 57 }),
  },
  {
    id: 'run-blues-major', scale: true, module: 3, mode: 'major', defaultBpm: 70,
    title: 'Escala blues maior', formula: '1-2-#2-3-5-6, duas oitavas subindo e descendo',
    hint: 'Mão direita. Em C: C D D# E G A C. É a pentatônica maior com a #2 (a terça menor, Eb) de passagem para a 3ª: não acentue.',
    build: buildRun(upAndDown(['1', '2', '#2', '3', '5', '6'], 2), 16, 'major', { lo: 57 }),
  },
  {
    id: 'run-65321', module: 3, mode: 'major', defaultBpm: 70,
    title: 'Run 6-5-3-2-1, oitava a oitava', formula: '6-5-3-2-1 descendo duas oitavas',
    hint: 'Mão direita. O desafio é a passagem do 1 para o 6 da oitava de baixo.',
    build: buildRun([1, 0].flatMap((o) => ['6', '5', '3', '2', '1'].map((t): [string, number] => [t, o])), 8, 'major', { lo: 57 }),
  },
  {
    id: 'run-65321-duas-maos', module: 3, mode: 'major', defaultBpm: 60,
    title: 'Run 6-5-3-2-1, mãos em oitavas', formula: '6-5-3-2-1 com as duas mãos',
    hint: 'As duas mãos tocam a mesma linha, com uma oitava de distância.',
    build: buildRun([1, 0].flatMap((o) => ['6', '5', '3', '2', '1'].map((t): [string, number] => [t, o])), 8, 'major', { lo: 57, bothHands: true }),
  },
  {
    id: 'shout-drive', module: 4, mode: 'major', defaultBpm: 72,
    title: 'Drive I7 – IV7', formula: 'Oitavas quebradas + acordes sincopados',
    hint: 'Esquerda grave-agudo sem parar. Em colcheias, a direita cai no 1, no "e" do 2 e no 4.',
    build: buildChords(driveI_IV(), 16),
  },
  {
    id: 'shout-walk', module: 4, mode: 'major', defaultBpm: 72,
    title: 'Shout com baixo andando', formula: '1-3-4-#4-5-5-1 em oitavas',
    hint: 'Em colcheias: esquerda no tempo, direita no contratempo. Termina com as duas juntas.',
    build: buildChords(shoutWalk(), 8),
  },
  {
    id: 'shout-turnaround', module: 4, mode: 'major', defaultBpm: 72,
    title: 'Shout com turnaround', formula: 'IV – #IVdim – I/5 – VI7 – II7 – V7 – I',
    hint: 'Em colcheias: dois tempos por acorde, esquerda no tempo, direita no contratempo.',
    build: buildChords(shoutTurnaround(), 16),
  },
  ...THEMED,
]

/* ------------------------------------------------------------------ */
/* Exercícios do usuário                                               */
/* ------------------------------------------------------------------ */

let custom: Exercise[] = []
const cache = new Map<string, BuiltExercise>()

export function setCustomExercises(list: Exercise[]) {
  custom = list
  cache.clear()
}
export const allExercises = () => [...EXERCISES, ...custom]

/** Exercícios por tema. Os do usuário entram no tema que ele escolheu, de fábrica ou novo. */
export function themes(): { title: string; items: Exercise[] }[] {
  const out = Object.entries(MODULES).map(([m, title]) => ({ title, items: EXERCISES.filter((e) => e.module === Number(m)) }))
  for (const e of custom) {
    const title = e.theme || OWN_THEME
    const t = out.find((x) => x.title.toLowerCase() === title.toLowerCase())
    if (t) t.items.push(e)
    else out.push({ title, items: [e] })
  }
  return out
}
export const exerciseById = (id: string) => EXERCISES.find((e) => e.id === id) ?? custom.find((e) => e.id === id)

/** Sem `figure`, devolve o exercício como foi escrito. No improviso a figura é só uma sugestão. */
export function buildExercise(id: string, tonic: number, figure?: Figure): BuiltExercise {
  const k = `${id}:${pc(tonic)}:${figure ?? ''}`
  let b = cache.get(k)
  if (!b) {
    const ex = exerciseById(id)!
    b = ex.build(pc(tonic))
    if (figure && !ex.open) b = applyFigure(b, figure, ex.melodic)
    cache.set(k, b)
  }
  return b
}

/** Exercício de troca de acordes: devolve quantos acordes cabem num tempo no estágio mais rápido. */
export function fastestChords(id: string): number | null {
  const ex = exerciseById(id)!
  const b = buildExercise(id, 0)
  return ex.open || isPhrase(b, ex.melodic) ? null : buildExercise(id, 0, 4).perBeat!
}
