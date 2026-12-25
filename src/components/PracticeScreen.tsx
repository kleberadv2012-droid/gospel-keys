import { useEffect, useMemo, useState } from 'react'
import { changeBpm, rateRound, skipKey, startSession, stopSession, togglePause } from '../controller'
import { CLEAN_REPS_TO_ADVANCE, MINUTE_STEP, type Phase, type Snapshot, type Verdict } from '../engine/session'
import { clock, secondsLabel, useData, useLive, useMidi, useNarrow } from '../hooks'
import { buildExercise, exerciseById, themes, type Exercise } from '../music/exercises'
import { CIRCLE_OF_FOURTHS, keyLabel } from '../music/theory'
import { configOf, freePlan, SECONDS_OPTIONS, startBpmFor, updateExercise } from '../store'
import { Keyboard } from './Keyboard'
import { FigurePicker } from './FigurePicker'
import { ModelView } from './ModelView'
import { NumberField } from './NumberField'
import { Timeline } from './Timeline'
import { VideoLink } from './VideoLink'

const PHASE: Record<Phase, string> = {
  idle: '', countin: 'Contagem', play: 'Tocando', rest: 'Pausa', paused: 'Pausado', done: 'Concluído',
}
const VERDICT: Record<Verdict, string> = { ok: 'Certa', early: 'Adiantada', late: 'Atrasada', wrong: 'Nota errada', free: '' }

export function PracticeScreen({ selected, onSelect }: { selected: string; onSelect: (id: string) => void }) {
  const data = useData()
  const { snapshot: snap, free, listening } = useLive()
  const midi = useMidi()
  const narrow = useNarrow()
  const active = !!snap && snap.phase !== 'done'
  const listen = active ? listening : data.settings.correction && midi.devices.length > 0
  const exId = active ? snap.exerciseId : selected
  const ex = exerciseById(exId)!
  const cfg = configOf(data, exId)
  /** Improviso não tem repetição limpa: o BPM fica nas mãos do músico. */
  const graded = listen && !ex.open
  const key = active ? snap.key : cfg.key
  const figure = active ? snap.figure : cfg.figure || 1
  const built = useMemo(() => buildExercise(exId, key, figure), [exId, key, figure])

  const [picked, setPicked] = useState(0)
  useEffect(() => setPicked(0), [exId, figure])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement).closest('input, select, button')) return
      e.preventDefault()
      if (active) void togglePause()
      else void startSession(freePlan(data, selected))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [active, data, selected])

  const pressed = useMemo(
    () => (active ? snap.pressed : new Map([...free].map((m): [number, Verdict] => [m, 'free']))),
    [active, snap?.pressed, free],
  )
  const step = built.steps[Math.min(picked, built.steps.length - 1)]

  const fit = useMemo(() => built.steps.flatMap((s) => s.notes.map((n) => n.midi)), [built])

  return (
    <div className="practice">
      <aside className="menu">
        {themes().map((m, i) => (
          <details key={m.title} open={m.items.some((e) => e.id === exId)}>
            <summary><h2>{i + 1}. {m.title}</h2></summary>
            {m.items.map((e) => (
              <button key={e.id} disabled={active} aria-pressed={e.id === exId} onClick={() => onSelect(e.id)}>{e.title}</button>
            ))}
          </details>
        ))}
      </aside>

      <main className={active ? 'running' : ''}>
        {narrow && !active && (
          <label className="chooser">Exercício
            <select value={exId} onChange={(e) => onSelect(e.target.value)}>
              {themes().map((m) => (
                <optgroup key={m.title} label={m.title}>
                  {m.items.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
                </optgroup>
              ))}
            </select>
          </label>
        )}
        <div className="title">
          <div>
            <h1>{ex.title}</h1>
            <p>{ex.formula}</p>
          </div>
          <div className="actions">
            {ex.url && <VideoLink url={ex.url} />}
            {active ? <>
              <button onClick={() => void togglePause()}>{snap.phase === 'paused' ? 'Continuar' : 'Pausar'}</button>
              <button onClick={skipKey}>{snap.round > 0 && snap.nextKey !== null && snap.nextExerciseId === exId ? `Ir para ${keyLabel(snap.nextKey, ex.mode)}` : 'Pular tonalidade'}</button>
              <button onClick={stopSession}>Encerrar</button>
            </> : <button className="primary" onClick={() => void startSession(freePlan(data, selected))}>Começar</button>}
          </div>
        </div>

        {snap && snap.totalLeft !== null && active && <RoutineBar snap={snap} />}
        {snap?.phase === 'done' && <Summary snap={snap} />}

        <Panel ex={ex} musicKey={key} snap={active ? snap : null} listen={graded} onBpm={(d) => changeBpm(exId, d)} bpm={active ? snap.bpm : graded ? startBpmFor(data, exId, key) : cfg.bpm} seconds={cfg.manual && !listen && cfg.raise ? 60 : cfg.secondsPerKey} manual={cfg.manual} raise={cfg.raise && !listen} />

        {active && !listen && <Review snap={snap} ex={ex} raise={cfg.raise} />}

        <FigurePicker exerciseId={exId} mode={cfg.figure} playing={active ? snap.figure : undefined} />

        <Timeline
          built={built} states={active ? snap.stepStates : []} target={active ? snap.targetStep : picked}
          rep={active && snap.phase === 'play' ? snap.rep : null}
          onPick={active ? undefined : setPicked}
        />
        {!narrow && <Keyboard expected={active ? snap.expected : step.notes} pressed={pressed} fit={fit} />}
        {active && listen && ex.open && <OpenFeedback snap={snap} />}
        {active && graded && <Feedback snap={snap} tolerance={data.settings.toleranceMs} />}
        <ModelView built={built} current={active ? snap.targetStep : picked} compact={narrow && active} />
        {!active && <ExerciseSetup key={ex.id} ex={ex} listen={listen} />}
        {!narrow && <Legend listen={listen} />}
      </main>
    </div>
  )
}

function Panel({ ex, musicKey, snap, bpm, seconds, listen, onBpm, manual, raise }: { manual: boolean; raise: boolean; listen: boolean; onBpm: (delta: number) => void; ex: Exercise; musicKey: number; snap: Snapshot | null; bpm: number; seconds: number }) {
  const left = snap?.secondsLeft ?? seconds
  const ending = snap?.phase === 'play' && !snap.round && left <= 5
  const frac = snap ? left / snap.segmentSeconds : 1
  const nextEx = snap?.nextExerciseId ? exerciseById(snap.nextExerciseId)! : null
  return (
    <div className={`panel ${listen ? '' : 'free'}`}>
      <div className="cell key-cell">
        <span className="cap">Tonalidade</span>
        <strong className="huge">{keyLabel(musicKey, ex.mode).replace(' menor', '')}{ex.mode === 'minor' && <small> menor</small>}</strong>
        <span className="sub">
          {snap?.phase === 'rest' ? `Começa em ${clock(snap.restLeft)}`
          : nextEx && snap?.nextKey != null ? `Próxima: ${keyLabel(snap.nextKey, nextEx.mode)}${nextEx.id !== snap.exerciseId ? ` (${nextEx.title})` : ''}`
          : snap ? 'Última tonalidade da rotina' : '\u00a0'}
        </span>
      </div>
      <div className="cell metro">
        <span className="cap">Metrônomo</span>
        <span className="bpm-row">
          {!listen && <button aria-label="Diminuir 4 BPM" onClick={() => onBpm(-4)}>−4</button>}
          <strong className="huge">{bpm}<small> BPM</small></strong>
          {!listen && <button aria-label="Aumentar 4 BPM" onClick={() => onBpm(4)}>+4</button>}
        </span>
        <span className="beats" aria-hidden="true">
          {[0, 1, 2, 3].map((b) => <i key={b} className={snap?.beat === b ? (b ? 'on' : 'on first') : ''} />)}
        </span>
      </div>
      <div className={`cell timer ${ending ? 'ending' : ''}`}>
        <span className="cap">{snap?.phase === 'play' && snap.round ? `Volta ${snap.round}${raise ? `, depois +${MINUTE_STEP}` : ''}` : snap ? PHASE[snap.phase] : manual ? 'Tempo por volta' : 'Tempo por tonalidade'}</span>
        <strong className="huge" role="timer">{snap?.phase === 'countin' ? Math.max(1, snap.beat + 1) : clock(left)}</strong>
        <span className="bar-track"><i style={{ width: `${Math.min(1, frac) * 100}%` }} /></span>
      </div>
      {listen && <div className="cell streak">
        <span className="cap">Repetições limpas</span>
        <span className="pips" aria-label={`${snap?.streak ?? 0} de ${CLEAN_REPS_TO_ADVANCE}`}>
          {Array.from({ length: CLEAN_REPS_TO_ADVANCE }, (_, i) => <i key={i} className={i < (snap?.streak ?? 0) ? 'on' : ''} />)}
        </span>
        <span className="sub">3 seguidas: +4 BPM{snap && snap.bpmUps > 0 ? ` (subiu ${snap.bpmUps}×)` : ''}</span>
      </div>}
    </div>
  )
}

/** Sem MIDI, quem julga a volta é o músico. */
function Review({ snap, ex, raise }: { snap: Snapshot; ex: Exercise; raise: boolean }) {
  const r = snap.review
  const where = r && `${r.past ? 'A volta que acabou' : 'Esta volta'} (${keyLabel(r.key, ex.mode)}, ${r.bpm} BPM)`
  return (
    <div className={`review ${r?.past && !r.rating ? 'ask' : ''}`} role="group" aria-label="Avalie a volta">
      <p aria-live="polite">{!r ? 'Avalie cada volta aqui.'
        : r.rating === 'clean' ? `${where}: limpa.`
        : r.rating === 'missed' ? `${where}: errei.${raise ? ' O BPM não sobe agora.' : ''}`
        : `${where}: como foi?`}</p>
      <button disabled={!r} aria-pressed={r?.rating === 'clean'} className="clean" onClick={() => rateRound('clean')}>Limpa</button>
      <button disabled={!r} aria-pressed={r?.rating === 'missed'} className="missed" onClick={() => rateRound('missed')}>Errei</button>
    </div>
  )
}

function RoutineBar({ snap }: { snap: Snapshot }) {
  return (
    <div className="routine-bar">
      <span>Rotina, exercício {snap.itemIdx + 1} de {snap.itemCount}: faltam <b>{clock(snap.itemLeft ?? 0)}</b></span>
      <span>Total restante: <b className="total">{clock(snap.totalLeft ?? 0)}</b> <small>sem contar contagens e pausas</small></span>
    </div>
  )
}

function Legend({ listen }: { listen: boolean }) {
  return (
    <ul className="legend">
      <li><i className="exp-L" />Esperada, esquerda</li>
      <li><i className="exp-R" />Esperada, direita</li>
      {listen && <><li><i className="hit-ok" />Certa</li>
      <li><i className="hit-late" />Fora do tempo</li>
      <li><i className="hit-wrong" />Errada</li></>}
    </ul>
  )
}

function OpenFeedback({ snap }: { snap: Snapshot }) {
  const v = snap.lastVerdict
  return (
    <div className="feedback open">
      <span className={`verdict ${v ?? ''}`}>{v === 'wrong' ? 'Fora da escala' : v ? 'Na escala' : 'Improvise com as notas do modelo'}</span>
      <dl className="counts">
        <div><dt>Na escala</dt><dd>{snap.stats.inScale}</dd></div>
        <div><dt>Fora da escala</dt><dd>{snap.stats.outScale}</dd></div>
      </dl>
    </div>
  )
}

const signed = (ms: number) => {
  const r = Math.round(ms)
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r)} ms`
}

function Feedback({ snap, tolerance }: { snap: Snapshot; tolerance: number }) {
  const { stats, lastDeltaMs: d, lastVerdict: v } = snap
  const range = Math.max(180, tolerance)
  const pos = (ms: number) => 50 + (Math.max(-range, Math.min(range, ms)) / range) * 50
  return (
    <div className="feedback">
      <div className="delta">
        <span className={`verdict ${v ?? ''}`}>{v ? VERDICT[v] : 'Toque junto com o clique'}{d !== null && v !== 'wrong' ? ` ${signed(d)}` : ''}</span>
        <div className="meter" aria-hidden="true">
          <i className="zone" style={{ left: `${pos(-tolerance)}%`, width: `${pos(tolerance) - pos(-tolerance)}%` }} />
          <i className="zero" />
          {d !== null && <i className={`mark ${v}`} style={{ left: `${pos(d)}%` }} />}
        </div>
        <div className="ends"><span>adiantada</span><span>atrasada</span></div>
      </div>
      <Counts snap={snap} />
      <p className="mean">Desvio médio<b>{stats.meanMs === null ? '–' : signed(stats.meanMs)}</b></p>
    </div>
  )
}

function Counts({ snap }: { snap: Snapshot }) {
  const s = snap.stats
  return (
    <dl className="counts">
      <div><dt>Certas</dt><dd>{s.ok}</dd></div>
      <div><dt>Fora do tempo</dt><dd>{s.timing}</dd></div>
      <div><dt>Erradas</dt><dd>{s.wrong}</dd></div>
      <div><dt>Perdidas</dt><dd>{s.miss}</dd></div>
      <div><dt>Rep. limpas</dt><dd>{s.cleanReps}/{s.reps}</dd></div>
    </dl>
  )
}

function Summary({ snap }: { snap: Snapshot }) {
  return (
    <div className="summary" role="status">
      <h2>Rotina concluída</h2>
      {snap.stats.reps > 0 && <Counts snap={snap} />}
      <button onClick={stopSession}>Fechar resumo</button>
    </div>
  )
}

function ExerciseSetup({ ex, listen }: { ex: Exercise; listen: boolean }) {
  const data = useData()
  const cfg = configOf(data, ex.id)
  const start = startBpmFor(data, ex.id, cfg.key)
  // A progressão toca ao menos uma vez em 1 e em 2 por tempo antes de chegar a 4.
  const before4 = ([1, 2] as const).reduce((s, f) => s + (buildExercise(ex.id, cfg.key, f).beats * 60) / (listen && !ex.open ? start : cfg.bpm), 0)
  return (
    <div className="setup">
      <p className="hint">{ex.hint}{listen ? '' : ' Sem teclado MIDI ligado, o app marca o tempo e mostra o modelo, mas não corrige. Você avalia cada volta na contagem: “Limpa” grava o BPM no histórico, “Errei” segura o BPM.'}{listen && ex.open ? ' Aqui o app só confere se a nota está na escala: não há melhor BPM.' : ''}</p>
      {!cfg.manual && cfg.figure === 0 && before4 >= cfg.secondsPerKey && <p className="hint warn">Neste BPM, {secondsLabel(cfg.secondsPerKey)} por tonalidade não chega às 4 notas por tempo. Aumente o tempo ou o BPM.</p>}
      <div className="fields">
        <label>BPM inicial
          <NumberField value={cfg.bpm} min={30} max={240} onChange={(bpm) => updateExercise(ex.id, { bpm })} />
        </label>
        {(!cfg.manual || listen || !cfg.raise) && <label>Tempo por {cfg.manual ? 'volta' : 'tonalidade'}
          <select value={cfg.secondsPerKey} onChange={(e) => updateExercise(ex.id, { secondsPerKey: Number(e.target.value) })}>
            {SECONDS_OPTIONS.map((s) => <option key={s} value={s}>{secondsLabel(s)}</option>)}
          </select>
        </label>}
        <label>Trocar de tonalidade
          <select value={cfg.manual ? 'manual' : 'auto'} onChange={(e) => updateExercise(ex.id, { manual: e.target.value === 'manual' })}>
            <option value="manual">Manual</option>
            <option value="auto">Automática</option>
          </select>
        </label>
        {!listen && <label>Velocidade
          <select value={cfg.raise ? 'up' : 'same'} onChange={(e) => updateExercise(ex.id, { raise: e.target.value === 'up' })}>
            <option value="up">+{MINUTE_STEP} por minuto</option>
            <option value="same">Não subir sozinha</option>
          </select>
        </label>}
        <label>Começar em
          <select value={cfg.key} onChange={(e) => updateExercise(ex.id, { key: Number(e.target.value) })}>
            {CIRCLE_OF_FOURTHS.map((k) => <option key={k} value={k}>{keyLabel(k, ex.mode)}</option>)}
          </select>
        </label>
      </div>
      {cfg.manual && <p className="hint">Você fica na mesma tonalidade até tocar em “Ir para…”. {!listen ? (cfg.raise ? 'Cada volta dura cerca de 1 minuto.' : '') : ex.open ? '' : 'O BPM sobe 4 a cada 3 repetições limpas.'}</p>}
      {listen && start !== cfg.bpm && <p className="hint">Nesta tonalidade você parte de {start} BPM, seu melhor nesta figura, e não do BPM inicial. Dá para mudar isso em Ajustes.</p>}
    </div>
  )
}
