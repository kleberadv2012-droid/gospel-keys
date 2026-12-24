import type { BuiltExercise, Exercise, ExStep } from './exercises'
import { intervalPc, keyboardName, pcOf, spell, tonicName, type Mode } from './theory'

/** Exercícios criados pelo usuário a partir de um vídeo, gravados pelo teclado. */

export interface CustomStep { midis: number[]; beats: number; label: string }
export interface CustomExercise {
  id: string
  title: string
  url: string
  /** Tema do menu; vazio = "Meus exercícios". */
  theme: string
  mode: Mode
  /** Tonalidade em que foi gravado (0 = C). */
  tonic: number
  bpm: number
  /** Notas abaixo desta são da mão esquerda. 0 = tudo direita, 128 = tudo esquerda. */
  split: number
  steps: CustomStep[]
}

export const STEP_BEATS = [0.5, 1, 1.5, 2, 3, 4]
/** Notas que começam até este intervalo uma da outra formam um acorde. */
const CHORD_GAP_MS = 90

/** Aceita só YouTube e Instagram, por https. Devolve o link normalizado ou null. */
export function parseVideoUrl(text: string): string | null {
  const t = text.trim()
  if (!t) return null
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:/i.test(t) ? t : `https://${t}`)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
    if (!/^(.+\.)?(youtube\.com|youtu\.be|instagram\.com)$/.test(u.hostname)) return null
    u.protocol = 'https:'
    return u.href
  } catch { return null }
}

/** Acrescenta uma nota tocada: junta ao último passo se veio colada, senão abre outro. */
export function addNote(steps: CustomStep[], midi: number, time: number, lastTime: number | null, beats: number): CustomStep[] {
  const last = steps[steps.length - 1]
  if (last && lastTime !== null && time - lastTime <= CHORD_GAP_MS) {
    if (last.midis.includes(midi)) return steps
    return [...steps.slice(0, -1), { ...last, midis: [...last.midis, midi].sort((a, b) => a - b) }]
  }
  return [...steps, { midis: [midi], beats, label: '' }]
}

const DEGREES = ['1', 'b2', '2', 'b3', '3', '4', 'b5', '5', 'b6', '6', 'b7', '7']
const mod12 = (n: number) => ((n % 12) + 12) % 12

/** Nome de uma altura dentro da tonalidade. */
export const nameIn = (key: string, midi: number) => keyboardName(spell(key, DEGREES[mod12(midi - pcOf(key))]))

/** "Dm7(9)/A" gravado em C vira "Gm7(9)/D" em F. Texto que não é cifra fica como está. */
export function transposeLabel(label: string, fromKey: string, toKey: string) {
  const root = (n: string) => {
    // Mantém o grau pela letra: F# em C é #4, e em Bb vira E (não Fb).
    const degree = (('CDEFGAB'.indexOf(n[0]) - 'CDEFGAB'.indexOf(fromKey[0]) + 7) % 7) + 1
    const alter = mod12(pcOf(n) - pcOf(fromKey) - intervalPc(String(degree)) + 6) - 6
    return keyboardName(spell(toKey, (alter < 0 ? 'b' : '#').repeat(Math.abs(alter)) + degree))
  }
  const m = /^([A-G][#b]?)(?=$|[^a-z]|m|dim|aug|sus|add|maj)(.*?)(?:\/([A-G][#b]?))?$/.exec(label.trim())
  if (!m) return label
  return root(m[1]) + m[2] + (m[3] ? `/${root(m[3])}` : '')
}

function shiftFor(c: CustomExercise, tonic: number) {
  const all = c.steps.flatMap((s) => s.midis)
  const min = Math.min(...all), max = Math.max(...all)
  const up = mod12(tonic - c.tonic)
  const options = [up, up - 12].sort((a, b) => Math.abs(a) - Math.abs(b))
  // Prefere não sair de C2–C7 (ou da região em que foi gravado, se já era maior).
  const lo = Math.min(36, min), hi = Math.max(96, max)
  return options.find((d) => min + d >= lo && max + d <= hi) ?? options.find((d) => min + d >= 21 && max + d <= 108) ?? options[0]
}

export function buildCustom(c: CustomExercise, tonic: number): BuiltExercise {
  const from = tonicName(c.tonic, c.mode)
  const key = tonicName(tonic, c.mode)
  const shift = shiftFor(c, tonic)
  let beat = 0
  const steps: ExStep[] = []
  for (const s of c.steps) {
    const notes = s.midis.map((m) => ({ midi: m + shift, name: nameIn(key, m + shift), hand: m < c.split ? 'L' as const : 'R' as const }))
    if (notes.length) {
      steps.push({ beat, dur: s.beats, label: s.label ? transposeLabel(s.label, from, key) : notes.length === 1 ? notes[0].name : notes.map((n) => n.name).join(' '), notes })
    }
    beat += s.beats
  }
  // Fecha em compassos inteiros, com pelo menos 2 tempos após o último ataque para avaliar a repetição.
  const lastOnset = steps[steps.length - 1].beat
  return { beats: Math.ceil(Math.max(beat, lastOnset + 2) / 4) * 4, steps }
}

export function toExercise(c: CustomExercise): Exercise {
  return {
    id: c.id, module: 0, theme: c.theme || undefined, title: c.title, mode: c.mode, defaultBpm: c.bpm, url: c.url || undefined,
    formula: `Gravado em ${tonicName(c.tonic, c.mode)}${c.mode === 'minor' ? ' menor' : ''}`,
    hint: 'Exercício criado por você.',
    build: (tonic) => buildCustom(c, tonic),
  }
}

/** Valida um exercício vindo do localStorage; null se não der para aproveitar. */
export function parseCustom(x: unknown): CustomExercise | null {
  const c = x as Partial<CustomExercise> | null
  if (!c || typeof c !== 'object' || typeof c.id !== 'string' || typeof c.title !== 'string' || !Array.isArray(c.steps)) return null
  const int = (v: unknown, lo: number, hi: number, d: number) => (Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi ? (v as number) : d)
  return {
    id: c.id, title: c.title,
    url: (typeof c.url === 'string' && parseVideoUrl(c.url)) || '',
    theme: typeof c.theme === 'string' ? c.theme.trim().slice(0, 40) : '',
    mode: c.mode === 'minor' ? 'minor' : 'major',
    tonic: int(c.tonic, 0, 11, 0), bpm: int(c.bpm, 30, 240, 70), split: int(c.split, 0, 128, 60),
    steps: c.steps
      .filter((s) => s && Array.isArray(s.midis) && STEP_BEATS.includes(s.beats))
      .map((s) => ({ midis: s.midis.filter((m) => Number.isInteger(m) && m >= 0 && m <= 127), beats: s.beats, label: typeof s.label === 'string' ? s.label : '' }))
      // Pausas no começo não têm efeito musical e quebrariam a contagem.
      .filter((s, i) => i > 0 || s.midis.length > 0),
  }
}
export const isRest = (s: CustomStep) => s.midis.length === 0
