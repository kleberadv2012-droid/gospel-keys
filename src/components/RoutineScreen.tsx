import { startSession } from '../controller'
import { clock, secondsLabel, useData, useLive } from '../hooks'
import { exerciseById, themes } from '../music/exercises'
import { keyLabel } from '../music/theory'
import { configOf, routinePlan, updateRoutine, type RoutineItem } from '../store'
import { NumberField } from './NumberField'

export function RoutineScreen({ onStarted }: { onStarted: () => void }) {
  const data = useData()
  const { snapshot } = useLive()
  const running = !!snapshot && snapshot.phase !== 'done'
  const items = data.routine
  const plan = routinePlan(data)
  const total = items.reduce((s, r) => s + r.minutes * 60, 0)
  const patch = (id: string, p: Partial<RoutineItem>) => updateRoutine(items.map((r) => (r.id === id ? { ...r, ...p } : r)))
  const move = (i: number, d: number) => {
    const a = [...items]
    ;[a[i], a[i + d]] = [a[i + d], a[i]]
    updateRoutine(a)
  }
  return (
    <main className="page">
      <div className="title">
        <div>
          <h1>Rotina</h1>
          <p>Os exercícios rodam em sequência, sem você tocar no computador. Só a troca manual de tonalidade espera por você.</p>
        </div>
        <div className="actions">
          <span className="total-time">{clock(total)}</span>
          <button className="primary" disabled={!items.length || running} onClick={() => { void startSession(plan); onStarted() }}>Começar rotina</button>
        </div>
      </div>
      {running && <p className="hint">Há uma sessão em andamento. Encerre em Praticar para iniciar a rotina.</p>}
      <ol className="routine">
        {items.map((r, i) => {
          const cfg = configOf(data, r.exerciseId)
          const keys = (r.minutes * 60) / cfg.secondsPerKey
          const mode = exerciseById(r.exerciseId)!.mode
          return (
            <li key={r.id}>
              <select aria-label={`Exercício ${i + 1}`} value={r.exerciseId} onChange={(e) => patch(r.id, { exerciseId: e.target.value })}>
                {themes().map((m) => (
                  <optgroup key={m.title} label={m.title}>
                    {m.items.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
                  </optgroup>
                ))}
              </select>
              <label className="inline"><NumberField aria-label="Minutos" value={r.minutes} min={1} max={90} onChange={(minutes) => patch(r.id, { minutes })} /> min</label>
              <span className="note">
                {cfg.manual ? '' : `${secondsLabel(cfg.secondsPerKey)} por tonalidade, `}{!cfg.manual
                  ? `${keys < 1 ? 1 : Math.ceil(keys)} tonalidade${Math.ceil(keys) === 1 ? '' : 's'} a partir de ${keyLabel(plan[i].key, mode)}`
                  : `troca manual, a partir de ${keyLabel(cfg.key, mode)}`}
              </span>
              <span className="row-actions">
                <button disabled={i === 0} aria-label="Subir" onClick={() => move(i, -1)}>↑</button>
                <button disabled={i === items.length - 1} aria-label="Descer" onClick={() => move(i, 1)}>↓</button>
                <button onClick={() => updateRoutine(items.filter((x) => x.id !== r.id))}>Remover</button>
              </span>
            </li>
          )
        })}
      </ol>
      {!items.length && <p className="hint">A rotina está vazia. Adicione o primeiro exercício.</p>}
      <button onClick={() => updateRoutine([...items, { id: crypto.randomUUID(), exerciseId: '251-gospel-9-13', minutes: 12 }])}>Adicionar exercício</button>
      <p className="hint">BPM inicial, notas por tempo, tempo e troca de tonalidade de cada exercício são os definidos na tela Praticar. Contagens e pausas entre tonalidades não descontam do tempo da rotina.</p>
    </main>
  )
}
