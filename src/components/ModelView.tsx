import { memo, useMemo } from 'react'
import type { BuiltExercise, ExNote, Hand } from '../music/exercises'
import { isBlack, pc } from '../music/theory'

interface Card { label: string; from: number; to: number; notes: ExNote[] }
const HAND: Record<Hand, string> = { L: 'Esquerda', R: 'Direita' }

/** Passos seguidos do mesmo acorde viram um cartão só. */
export function groupSteps(built: BuiltExercise): Card[] {
  const out: Card[] = []
  built.steps.forEach((s, i) => {
    let c = out[out.length - 1]
    if (!c || c.label !== s.label) out.push((c = { label: s.label, from: i, to: i, notes: [] }))
    c.to = i
    for (const n of s.notes) if (!c.notes.some((x) => x.midi === n.midi && x.hand === n.hand)) c.notes.push(n)
  })
  return out
}

/** Linha melódica: cada passo é uma nota só (ou a mesma nota nas duas mãos). */
export const isLine = (b: BuiltExercise) => b.steps.length > 4 && b.steps.every((s) => s.notes.every((n) => pc(n.midi) === pc(s.notes[0].midi)))

const MiniKeyboard = memo(function MiniKeyboard({ notes, hand, now }: { notes: ExNote[]; hand: Hand; now?: number }) {
  const on = new Map(notes.map((n) => [n.midi, n]))
  let low = Math.min(...on.keys()) - 1
  let high = Math.max(...on.keys()) + 1
  if (isBlack(low)) low--
  while (isBlack(high) || high - low < 12) high++
  const keys = Array.from({ length: high - low + 1 }, (_, i) => low + i)
  const whites = keys.filter((m) => !isBlack(m))
  const w = 100 / whites.length
  const x = (m: number) => whites.filter((k) => k < m).length * w
  const key = (m: number) => {
    const n = on.get(m)
    const black = isBlack(m)
    return (
      <span
        key={m} className={`key ${black ? 'black' : 'white'} ${n ? `exp-${hand}` : ''} ${m === now ? 'now' : ''}`}
        style={{ left: `${black ? x(m) - w * 0.36 : x(m)}%`, width: `${black ? w * 0.72 : w}%` }}
      >{n ? <b>{n.name}</b> : m === 60 ? <small>C4</small> : null}</span>
    )
  }
  return <div className="mini" aria-hidden="true">{whites.map(key)}{keys.filter(isBlack).map(key)}</div>
})

function HandModel({ notes, hand, now }: { notes: ExNote[]; hand: Hand; now?: number }) {
  const mine = notes.filter((n) => n.hand === hand)
  if (!mine.length) return null
  const degrees = mine.every((n) => n.degree) ? mine.map((n) => n.degree).join(' ') : ''
  return (
    <div className="hand">
      <p><b className={hand}>{HAND[hand]}</b> <span className="sr">{mine.map((n) => n.name).join(' ')}</span>{now === undefined && degrees && <span>{degrees}</span>}</p>
      <MiniKeyboard notes={mine} hand={hand} now={now} />
    </div>
  )
}

/** Como o exercício deve ser tocado. Fica sempre na tela, parado ou tocando. */
export function ModelView({ built, current, compact }: { built: BuiltExercise; current: number; compact: boolean }) {
  const cards = useMemo(() => groupSteps(built), [built])
  const all = useMemo(() => built.steps.flatMap((s) => s.notes), [built])
  if (isLine(built)) {
    const now = built.steps[current]?.notes
    const chords = built.steps.some((s) => s.label !== s.notes[0].name)
    return (
      <section className="model" aria-label="Modelo">
        <h2>Modelo</h2>
        <ol className={`sequence ${built.steps.length > 20 ? 'long' : ''}`}>
          {built.steps.map((s, i) => <li key={i} className={i === current ? 'on' : ''}>{chords && <em>{s.label !== built.steps[i - 1]?.label ? s.label : '\u00a0'}</em>}<b>{s.notes[0].name}</b>{s.notes[0].degree && <small>{s.notes[0].degree}</small>}</li>)}
        </ol>
        <div className="hands">
          {(['L', 'R'] as const).map((h) => <HandModel key={h} notes={all} hand={h} now={now?.find((n) => n.hand === h)?.midi ?? -1} />)}
        </div>
      </section>
    )
  }
  const at = Math.max(0, cards.findIndex((c) => current >= c.from && current <= c.to))
  // No celular, com muitos acordes, mostra o atual e o próximo.
  const shown = compact && cards.length > 3 ? [at, (at + 1) % cards.length] : cards.map((_, i) => i)
  return (
    <section className="model" aria-label="Modelo">
      <h2>Modelo</h2>
      <div className="cards">
        {shown.map((i, pos) => (
          <article key={shown.length === cards.length ? i : pos} className={i === at ? 'on' : ''}>
            <h3>{cards[i].label}</h3>
            <div className="hands"><HandModel notes={cards[i].notes} hand="L" /><HandModel notes={cards[i].notes} hand="R" /></div>
          </article>
        ))}
      </div>
    </section>
  )
}
