/** Teoria básica: intervalos, grafia das notas e ciclo de quartas. */

/** 'modal' usa a grafia menor, mas não se anuncia como tom menor. */
export type Mode = 'major' | 'minor' | 'modal'

/** Ciclo de quartas a partir de C, em classes de altura (0 = C). */
export const CIRCLE_OF_FOURTHS = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7] as const

export const nextInCircle = (pc: number) => (pc + 5) % 12

const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const MINOR_KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'G#', 'A', 'Bb', 'B']
const FLAT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B']
const SHARP_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const LETTERS = 'CDEFGAB'
const NATURAL = [0, 2, 4, 5, 7, 9, 11]

export const tonicName = (pc: number, mode: Mode) => (mode === 'major' ? MAJOR_KEYS : MINOR_KEYS)[pc]
export const keyLabel = (pc: number, mode: Mode) => tonicName(pc, mode) + (mode === 'minor' ? ' menor' : '')

const mod = (n: number, m: number) => ((n % m) + m) % m

/** "b7" → { semis: 10, degree: 7 }; "9" → { semis: 14, degree: 9 }. */
export function parseInterval(token: string) {
  const m = /^([b#]*)(\d+)$/.exec(token)
  if (!m) throw new Error(`Intervalo inválido: ${token}`)
  const degree = Number(m[2])
  const alter = [...m[1]].reduce((s, c) => s + (c === '#' ? 1 : -1), 0)
  const semis = NATURAL[(degree - 1) % 7] + 12 * Math.floor((degree - 1) / 7) + alter
  return { semis, degree }
}

export const intervalPc = (token: string) => mod(parseInterval(token).semis, 12)

export function pcOf(name: string) {
  const alter = [...name.slice(1)].reduce((s, c) => s + (c === '#' ? 1 : -1), 0)
  return mod(NATURAL[LETTERS.indexOf(name[0])] + alter, 12)
}

/** Nome da nota a um intervalo da fundamental, com a letra teoricamente correta. */
export function spell(root: string, token: string): string {
  const { degree } = parseInterval(token)
  const pc = mod(pcOf(root) + intervalPc(token), 12)
  const letterIdx = (LETTERS.indexOf(root[0]) + degree - 1) % 7
  const alter = mod(pc - NATURAL[letterIdx] + 6, 12) - 6
  // Dobrado bemol/sustenido está certo no papel, mas atrapalha a leitura rápida.
  if (Math.abs(alter) > 1) return (alter < 0 ? FLAT_NAMES : SHARP_NAMES)[pc]
  return LETTERS[letterIdx] + (alter === 1 ? '#' : alter === -1 ? 'b' : '')
}

/** Nome prático para escrever sobre a tecla: nada de B#, E#, Cb ou Fb. */
export function keyboardName(name: string): string {
  return { 'B#': 'C', 'E#': 'F', Cb: 'B', Fb: 'E' }[name] ?? name
}

const BLACK = new Set([1, 3, 6, 8, 10])
export const isBlack = (midi: number) => BLACK.has(mod(midi, 12))
export const pc = (midi: number) => mod(midi, 12)
