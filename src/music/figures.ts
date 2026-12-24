import type { BuiltExercise, ExStep } from './builders'
import { pc } from './theory'

/** Notas por tempo: semínima, duas colcheias, quatro semicolcheias. */
export type Figure = 1 | 2 | 4
/** 0 = progressão: começa em 1 por tempo, passa a 2 e termina em 4. */
export type FigureMode = 0 | Figure
export const FIGURES: Figure[] = [1, 2, 4]
export const FIGURE_MODES: FigureMode[] = [0, 1, 2, 4]
export const FIGURE_NAME: Record<FigureMode, string> = { 0: 'Progressão', 1: 'Semínima', 2: 'Colcheias', 4: 'Semicolcheias' }
export const FIGURE_LABEL: Record<FigureMode, string> = { 0: '1, 2 e 4', 1: '1 por tempo', 2: '2 por tempo', 4: '4 por tempo' }
export const isFigureMode = (x: unknown): x is FigureMode => FIGURE_MODES.includes(x as FigureMode)

/** Maior duração (2, 1 ou ½ tempo) da qual todos os ataques são múltiplos. */
function unit(steps: ExStep[]) {
  return [2, 1].find((u) => steps.every((s) => s.beat % u === 0)) ?? 0.5
}

/** Frases e padrões mudam de velocidade; acordes parados são repetidos. */
export const isPhrase = (b: BuiltExercise, melodic = false) =>
  melodic || unit(b.steps) < 1 || (b.steps.length > 1 && b.steps.every((s) => s.notes.every((n) => pc(n.midi) === pc(s.notes[0].midi))))

/** Sobram 2 tempos depois do último ataque: a repetição é avaliada antes da próxima. */
const bars = (lastOnset: number) => Math.ceil((lastOnset + 2) / 4 - 1e-9) * 4

export function applyFigure(b: BuiltExercise, figure: Figure, melodic = false): BuiltExercise {
  if (isPhrase(b, melodic)) {
    const f = 1 / figure / unit(b.steps)
    const steps = b.steps.map((s) => ({ ...s, beat: s.beat * f, dur: s.dur * f }))
    const last = steps[steps.length - 1]
    const beats = bars(last.beat)
    last.dur = Math.min(Math.max(last.dur, 1), beats - last.beat)
    return { beats, steps }
  }
  const steps: ExStep[] = []
  const stop = b.beats - 2
  b.steps.forEach((s, i) => {
    const end = Math.min(s.beat + s.dur, b.steps[i + 1]?.beat ?? Infinity)
    const hits = Math.max(1, Math.round((Math.min(end, stop) - s.beat) * figure))
    for (let k = 0; k < hits; k++) steps.push({ ...s, beat: s.beat + k / figure, dur: 1 / figure })
    // O último acorde termina sustentado.
    if (i === b.steps.length - 1) {
      if (s.beat < stop) steps.push({ ...s, beat: stop, dur: 2 })
      else steps[steps.length - 1].dur = Math.min(s.dur, b.beats - s.beat)
    }
  })
  return { beats: b.beats, steps }
}
