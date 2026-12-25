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
export const CHORD_NAME: Record<FigureMode, string> = { 0: 'Progressão', 1: 'Um por tempo', 2: 'Dois por tempo', 4: 'Mais rápido' }
export const isFigureMode = (x: unknown): x is FigureMode => FIGURE_MODES.includes(x as FigureMode)

/** Maior duração (2, 1 ou ½ tempo) da qual todos os ataques são múltiplos. */
function unit(steps: ExStep[]) {
  return [2, 1].find((u) => steps.every((s) => s.beat % u === 0)) ?? 0.5
}

/** Frases e padrões mudam de velocidade; nos exercícios de acordes muda o ritmo das trocas. */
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
    return { beats, perBeat: figure, steps }
  }
  // Acordes: a figura diz quantas trocas de acorde cabem num tempo. O último fica sustentado.
  const perBeat = chordsPerBeat(b, figure)
  const steps = b.steps.map((s, i) => ({ ...s, beat: i / perBeat, dur: 1 / perBeat }))
  const last = steps[steps.length - 1]
  const beats = bars(last.beat)
  last.dur = beats - last.beat
  return { beats, perBeat, steps }
}

/** O terceiro estágio põe os 3 acordes de um 2-5-1 num tempo só; com mais acordes, vão 4 por tempo. */
const chordsPerBeat = (b: BuiltExercise, figure: Figure) => (figure === 4 && b.steps.length === 3 ? 3 : figure)
