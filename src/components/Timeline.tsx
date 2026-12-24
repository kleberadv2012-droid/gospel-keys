import { useEffect, useRef } from 'react'
import { audioReady, heard } from '../audio/audio'
import type { NoteState } from '../engine/session'
import type { BuiltExercise, Hand } from '../music/exercises'

interface Props {
  built: BuiltExercise
  states: NoteState[]
  target: number
  rep: { start: number; end: number } | null
  onPick?: (step: number) => void
}
const STATE_LABEL: Record<NoteState, string> = { pending: '', ok: 'certa', early: 'adiantada', late: 'atrasada', miss: 'perdida' }

/** Um compasso-guia da repetição: acordes em cima, uma pista por mão, cursor no tempo ouvido. */
export function Timeline({ built, states, target, rep, onPick }: Props) {
  const head = useRef<HTMLDivElement>(null)
  const start = rep?.start
  const end = rep?.end
  useEffect(() => {
    if (start === undefined || end === undefined) return
    let id = 0
    const draw = () => {
      if (audioReady() && head.current) {
        const p = Math.min(1, Math.max(0, (heard() - start) / (end - start)))
        head.current.style.left = `${p * 100}%`
      }
      id = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(id)
  }, [start, end])

  const x = (b: number) => `${(b / built.beats) * 100}%`
  const hands: Hand[] = (['R', 'L'] as Hand[]).filter((h) => built.steps.some((s) => s.notes.some((n) => n.hand === h)))
  return (
    <div className="timeline">
      {hands.map((h) => <span key={h} className={`lane-name ${h}`}>{h === 'R' ? 'Dir.' : 'Esq.'}</span>)}
      <div className="track">
        {Array.from({ length: built.beats }, (_, b) => <i key={b} className={b % 4 ? 'grid' : 'grid bar'} style={{ left: x(b) }} />)}
        <div className="labels">
          {built.steps.map((s, i) => (i === 0 || built.steps[i - 1].label !== s.label)
            ? <span key={i} className={i <= target && built.steps.slice(i, target + 1).every((t) => t.label === s.label) ? 'on' : ''} style={{ left: x(s.beat) }}>{s.label}</span> : null)}
        </div>
        {hands.map((h) => (
          <div className="lane" key={h}>
            {built.steps.map((s, i) => {
              const notes = s.notes.filter((n) => n.hand === h)
              if (!notes.length) return null
              const st = states[i] ?? 'pending'
              const desc = `${s.label}: ${notes.map((n) => n.name).join(' ')}${STATE_LABEL[st] ? ` (${STATE_LABEL[st]})` : ''}`
              return (
                <button
                  key={i} type="button" disabled={!onPick} onClick={() => onPick?.(i)} title={desc} aria-label={desc}
                  className={`block ${h} ${st} ${i === target ? 'target' : ''}`}
                  style={{ left: x(s.beat), width: `calc(${x(s.dur)} - 3px)` }}
                >{s.dur >= 1 && built.steps.length < 9 ? notes.map((n) => n.name).join(' ') : ''}</button>
              )
            })}
          </div>
        ))}
        {rep && <div className="playhead" ref={head} />}
      </div>
    </div>
  )
}
