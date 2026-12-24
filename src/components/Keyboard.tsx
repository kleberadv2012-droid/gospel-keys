import { memo } from 'react'
import { input } from '../controller'
import type { Verdict } from '../engine/session'
import type { ExNote } from '../music/exercises'
import { isBlack } from '../music/theory'

interface Props {
  expected: ExNote[]
  pressed: ReadonlyMap<number, Verdict>
  /** Notas que precisam aparecer: o teclado cresce além de C2–C7 se for preciso. */
  fit?: number[]
}

export const Keyboard = memo(function Keyboard({ expected, pressed, fit = [] }: Props) {
  const low = Math.floor(Math.min(36, ...fit) / 12) * 12
  const high = Math.ceil(Math.max(96, ...fit) / 12) * 12
  const keys = Array.from({ length: high - low + 1 }, (_, i) => low + i)
  const whites = keys.filter((m) => !isBlack(m))
  const W = 100 / whites.length
  const whitesBelow = (m: number) => whites.filter((x) => x < m).length
  const exp = new Map(expected.map((n) => [n.midi, n]))
  const key = (m: number) => {
    const black = isBlack(m)
    const e = exp.get(m)
    const v = pressed.get(m)
    const cls = ['key', black ? 'black' : 'white', e ? `exp-${e.hand}` : '', v ? `hit-${v}` : ''].join(' ')
    const style = black
      ? { left: `${whitesBelow(m) * W - W * 0.31}%`, width: `${W * 0.62}%` }
      : { left: `${whitesBelow(m) * W}%`, width: `${W}%` }
    return (
      <div
        key={m} className={cls} style={style} data-midi={m}
        onPointerDown={(ev) => {
          ev.currentTarget.setPointerCapture(ev.pointerId)
          input.noteOn(m, ev.timeStamp)
        }}
        onLostPointerCapture={() => input.noteOff(m)}
      >
        {e ? <b>{e.name}</b> : m % 12 === 0 ? <small>C{m / 12 - 1}</small> : null}
      </div>
    )
  }
  return (
    <div className="keyboard" role="img" aria-label={`Teclado virtual. Notas esperadas: ${expected.map((n) => n.name).join(', ') || 'nenhuma'}`}>
      {whites.map(key)}
      {keys.filter(isBlack).map(key)}
    </div>
  )
})
