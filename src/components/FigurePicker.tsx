import { changeFigure } from '../controller'
import { FIGURE_LABEL, FIGURE_MODES, FIGURE_NAME, type Figure, type FigureMode } from '../music/figures'

/** Semínima, duas colcheias ligadas ou quatro semicolcheias ligadas. */
export function FigureIcon({ figure }: { figure: Figure }) {
  const gap = figure === 4 ? 13 : 17
  const w = 13 + gap * (figure - 1)
  const stem = (i: number) => 11 + i * gap
  return (
    <svg className="figure" viewBox={`0 0 ${w} 36`} width={w} height="36" aria-hidden="true" fill="currentColor">
      {Array.from({ length: figure }, (_, i) => (
        <g key={i}>
          <ellipse cx={6 + i * gap} cy="30" rx="5.6" ry="4.1" transform={`rotate(-22 ${6 + i * gap} 30)`} />
          <rect x={stem(i) - 1} y="3" width="1.8" height="26" />
        </g>
      ))}
      {figure > 1 && <rect x={stem(0) - 1} y="3" width={gap * (figure - 1) + 1.8} height="4.5" />}
      {figure > 2 && <rect x={stem(0) - 1} y="10" width={gap * (figure - 1) + 1.8} height="4.5" />}
    </svg>
  )
}

/** Um botão por figura. Na progressão, marca também a que está soando. */
export function FigurePicker({ exerciseId, mode, playing }: { exerciseId: string; mode: FigureMode; playing?: Figure }) {
  return (
    <fieldset className="figures">
      <legend>Notas por tempo</legend>
      {FIGURE_MODES.map((m) => (
        <button key={m} type="button" aria-pressed={m === mode} className={mode === 0 && m !== 0 && m === playing ? 'now' : ''} aria-label={`${FIGURE_NAME[m]}: ${FIGURE_LABEL[m]}`} onClick={() => changeFigure(exerciseId, m)}>
          <span className="draw">{m === 0 ? <><FigureIcon figure={1} /><i>›</i><FigureIcon figure={2} /><i>›</i><FigureIcon figure={4} /></> : <FigureIcon figure={m} />}</span>
          <span className="name">{FIGURE_NAME[m]}</span><small>{FIGURE_LABEL[m]}</small>
        </button>
      ))}
    </fieldset>
  )
}
