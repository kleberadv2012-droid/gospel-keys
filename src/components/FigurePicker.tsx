import { changeFigure } from '../controller'
import { fastestChords } from '../music/exercises'
import { CHORD_NAME, FIGURE_LABEL, FIGURE_MODES, FIGURE_NAME, type Figure, type FigureMode } from '../music/figures'

/** Semínima, duas colcheias, tercina ou quatro semicolcheias. */
export function FigureIcon({ figure }: { figure: Figure | 3 }) {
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
      {figure === 3 && <text x={w / 2 + 2} y="19" fontSize="12" fontWeight="700" textAnchor="middle" stroke="var(--panel)" strokeWidth="4" paintOrder="stroke">3</text>}
      {figure === 4 && <rect x={stem(0) - 1} y="10" width={gap * (figure - 1) + 1.8} height="4.5" />}
    </svg>
  )
}

/** Um botão por figura. Na progressão, marca também a que está soando. */
export function FigurePicker({ exerciseId, mode, playing }: { exerciseId: string; mode: FigureMode; playing?: Figure }) {
  const chords = fastestChords(exerciseId)
  const last = chords === 3 ? 3 : 4
  const name = chords ? CHORD_NAME : FIGURE_NAME
  const label = !chords ? FIGURE_LABEL : {
    0: chords === 3 ? '1, 2 e os 3' : '1, 2 e 4', 1: '1 acorde', 2: '2 acordes', 4: chords === 3 ? '3 em 1 tempo' : '4 acordes',
  }
  return (
    <fieldset className="figures">
      <legend>{chords ? 'Acordes por tempo' : 'Notas por tempo'}</legend>
      {FIGURE_MODES.map((m) => (
        <button key={m} type="button" aria-pressed={m === mode} className={mode === 0 && m !== 0 && m === playing ? 'now' : ''} aria-label={`${name[m]}: ${label[m]}`} onClick={() => changeFigure(exerciseId, m)}>
          <span className="draw">{m === 0 ? <><FigureIcon figure={1} /><i>›</i><FigureIcon figure={2} /><i>›</i><FigureIcon figure={last} /></> : <FigureIcon figure={m === 4 ? last : m} />}</span>
          <span className="name">{name[m]}</span><small>{label[m]}</small>
        </button>
      ))}
    </fieldset>
  )
}
