import { useState } from 'react'
import { ask } from './confirm'
import { bestOf, clearHistory, type Data } from '../store'
import { clock, useData } from '../hooks'
import { exerciseById, themes } from '../music/exercises'
import { FIGURE_LABEL, FIGURE_MODES, FIGURE_NAME, type FigureMode } from '../music/figures'
import { CIRCLE_OF_FOURTHS, tonicName } from '../music/theory'

const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' })

export function HistoryScreen() {
  const data = useData()
  const [figure, setFigure] = useState<FigureMode>(0)
  const empty = !Object.keys(data.best).length && !Object.keys(data.practice).length
  return (
    <main className="page">
      <div className="title">
        <div>
          <h1>Histórico</h1>
          <p>Com MIDI, o melhor BPM exige 3 repetições limpas seguidas. Com asterisco (*), foi você que avaliou a volta como limpa.</p>
        </div>
        <div className="actions">
          <button disabled={empty} onClick={async () => { if (await ask('Apagar todos os melhores BPMs e tempos praticados? Não dá para desfazer.', 'Apagar')) clearHistory() }}>Apagar histórico</button>
        </div>
      </div>
      <h2>Melhor BPM por tonalidade</h2>
      <label className="inline">Notas ou acordes por tempo{' '}
        <select value={figure} onChange={(e) => setFigure(Number(e.target.value) as FigureMode)}>{FIGURE_MODES.map((m) => <option key={m} value={m}>{FIGURE_NAME[m]} ({FIGURE_LABEL[m]})</option>)}</select>
      </label>
      <div className="scroll">
        <table className="best">
          <thead><tr><th>Exercício</th>{CIRCLE_OF_FOURTHS.map((k) => <th key={k}>{tonicName(k, 'major')}</th>)}</tr></thead>
          {themes().map((m) => (
            <tbody key={m.title}>
              <tr className="group"><th colSpan={13}>{m.title}</th></tr>
              {m.items.map((e) => (
                <tr key={e.id}>
                  <th>{e.title}</th>
                  {CIRCLE_OF_FOURTHS.map((k) => {
                    const b = bestOf(data, e.id, k, figure)
                    const s = bestOf(data, e.id, k, figure, true)
                    return <td key={k} title={[b && `Pelo MIDI em ${dayLabel(b.date)}`, s && `Avaliado por você em ${dayLabel(s.date)}`].filter(Boolean).join('. ') || undefined}>{b?.bpm}{s && <small className="self">{s.bpm}*</small>}{!b && !s && <span className="none">–</span>}</td>
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <h2>Tempo praticado por dia</h2>
      <PracticeLog practice={data.practice} />
    </main>
  )
}

function PracticeLog({ practice }: { practice: Data['practice'] }) {
  const days = Object.keys(practice).sort().reverse()
  if (!days.length) return <p className="hint">Nada registrado ainda. O tempo entra aqui assim que você começar a tocar.</p>
  return (
    <table className="log">
      <thead><tr><th>Dia e exercício</th><th>Tempo</th></tr></thead>
      {days.map((d) => {
        const rows = Object.entries(practice[d]).sort((a, b) => b[1] - a[1])
        return (
          <tbody key={d}>
            <tr className="group"><th>{dayLabel(d)}</th><td>{clock(rows.reduce((s, r) => s + r[1], 0), false)}</td></tr>
            {rows.map(([id, s]) => <tr key={id}><th>{exerciseById(id)?.title ?? 'Exercício apagado'}</th><td>{clock(s, false)}</td></tr>)}
          </tbody>
        )
      })}
    </table>
  )
}
