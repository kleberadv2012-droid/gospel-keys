import { buildExercise, exerciseById, type ExNote } from '../music/exercises'
import { FIGURES, type Figure, type FigureMode } from '../music/figures'
import { nextInCircle } from '../music/theory'

/**
 * Motor da sessão: contagem, repetições, correção, cronômetro e rotina.
 *
 * Trabalha com dois relógios, ambos em segundos do AudioContext:
 *  - now():   posição de agendamento (o que já pode ser enviado à placa de som);
 *  - heard(): o que está saindo do alto-falante neste instante.
 * O som é agendado por now(); a execução do músico é julgada por heard().
 */

export const REP_AHEAD = 0.3
const CUE_AHEAD = 0.12
const EPS = 1e-4
export const BEATS_PER_BAR = 4
export const CLEAN_REPS_TO_ADVANCE = 3
export const BPM_STEP = 4
export const MAX_BPM = 260
/** Troca manual no treino livre: o tom só acaba quando o músico manda (11 dias). */
const NO_LIMIT = 1e6

export type NoteState = 'pending' | 'ok' | 'early' | 'late' | 'miss'
export type Verdict = 'ok' | 'early' | 'late' | 'wrong' | 'free'
export type Phase = 'idle' | 'countin' | 'play' | 'rest' | 'paused' | 'done'

export interface PlanItem {
  exerciseId: string
  secondsPerKey: number
  /**
   * Troca de tom manual: fica no mesmo tom, em voltas de `secondsPerKey` emendadas no fim da frase,
   * até skip(). Cada volta recomeça a progressão das figuras.
   */
  manual?: boolean
  /** Na troca manual sem correção, sobe o BPM a cada volta. */
  raise?: boolean
  key: number
  /** Notas por tempo; 0 = progressão 1, 2, 4. Sem valor: como foi escrito. */
  figure?: FigureMode
  /** null = sem limite (treino livre). */
  totalSeconds: number | null
}

export interface EngineOptions {
  /** false = só metrônomo: nada é corrigido e o modelo anda com o tempo. */
  listen: boolean
  toleranceMs: number
  restSeconds: number
}

export interface AudioOut {
  /** `sub`: subdivisão da figura, entre um tempo e outro. */
  click(time: number, accent: boolean, sub: boolean): void
  warn(time: number): void
  cancel(): void
}

export interface EngineDeps {
  now(): number
  heard(): number
  out: AudioOut
  startBpm(exerciseId: string, key: number): number
  onBest(exerciseId: string, key: number, bpm: number, figure: FigureMode): void
  onPractice(exerciseId: string, seconds: number): void
  /** Uma tonalidade completou o tempo inteiro. */
  onKeyDone(exerciseId: string, nextKey: number): void
}

interface JudgedNote extends ExNote { time: number; state: NoteState }
interface Rep {
  start: number
  end: number
  bpm: number
  steps: { time: number; notes: JudgedNote[] }[]
  partial: boolean
  open: boolean
  figure?: Figure
  round: number
  roundStart: number
  wrong: number
  done: boolean
}
interface Segment {
  itemIdx: number
  key: number
  t0: number
  playStart: number
  playEnd: number
  usedBefore: number
  /** Tempo cheio da tonalidade (não foi cortada pelo fim do item da rotina). */
  full: boolean
  bpm: number
  streak: number
  nextRep: number
  reps: Rep[]
  mode?: FigureMode
  /** Progressão: etapa atual e repetições nela. */
  stage: number
  stageReps: number
  /** Início (já descontadas as pausas) da volta: o tom inteiro, ou uma das voltas da troca manual. */
  roundStart: number
  round: number
  closed: boolean
}
type Cue = { time: number } & (
  | { kind: 'click'; accent: boolean; sub?: boolean }
  | { kind: 'warn' }
)

export interface Stats { ok: number; timing: number; wrong: number; miss: number; meanMs: number | null; cleanReps: number; reps: number; inScale: number; outScale: number }

export interface Snapshot {
  phase: Phase
  exerciseId: string
  key: number
  nextKey: number | null
  nextExerciseId: string | null
  bpm: number
  /** Figura que está soando (ou que vai começar). */
  figure?: Figure
  streak: number
  beat: number
  /** Volta atual na troca manual; 0 = troca automática. */
  round: number
  secondsLeft: number
  segmentSeconds: number
  restLeft: number
  stepStates: NoteState[]
  targetStep: number
  expected: ExNote[]
  rep: { start: number; end: number } | null
  pressed: ReadonlyMap<number, Verdict>
  lastDeltaMs: number | null
  lastVerdict: Verdict | null
  bpmUps: number
  stats: Stats
  itemIdx: number
  itemCount: number
  itemLeft: number | null
  totalLeft: number | null
}

const worst = (states: NoteState[]): NoteState =>
  states.includes('miss') ? 'miss'
  : states.includes('pending') ? 'pending'
  : states.includes('late') ? 'late'
  : states.includes('early') ? 'early' : 'ok'

export class SessionEngine {
  private segs: Segment[] = []
  private cues: Cue[] = []
  private running = false
  private paused: { seg: Segment; left: number } | null = null
  private finished = false
  private lastHeard = 0
  private pressed = new Map<number, Verdict>()
  private lastDelta: number | null = null
  private lastVerdict: Verdict | null = null
  private sumDelta = 0
  private counts = { ok: 0, timing: 0, wrong: 0, miss: 0, cleanReps: 0, reps: 0, inScale: 0, outScale: 0 }
  private bpmUps = 0

  constructor(private plan: PlanItem[], private opts: EngineOptions, private deps: EngineDeps) {
    if (!plan.length) throw new Error('Plano vazio')
  }

  setOptions(o: Partial<EngineOptions>) { this.opts = { ...this.opts, ...o } }
  get isRunning() { return this.running }

  start() {
    this.running = true
    this.lastHeard = this.deps.heard()
    this.beginItem(0, this.deps.now() + 0.15)
    this.tick()
  }

  stop() {
    this.accrue(this.deps.heard())
    this.running = false
    this.cues = []
    this.deps.out.cancel()
  }

  pause() {
    if (!this.running || this.paused || this.finished) return
    const h = this.deps.heard()
    this.accrue(h)
    const seg = this.currentSeg(h)
    this.paused = { seg, left: Math.max(0, seg.playEnd - Math.max(h, seg.playStart)) }
    this.cues = []
    this.deps.out.cancel()
  }

  resume() {
    if (!this.paused) return
    const { seg, left } = this.paused
    this.paused = null
    this.lastHeard = this.deps.heard()
    const t0 = this.deps.now() + 0.15
    if (left < 0.5) {
      this.closeSegment(seg)
      this.beginNextOrFinish(seg, t0)
    } else {
      const used = seg.usedBefore + (seg.playEnd - seg.playStart - left)
      const next = this.makeSegment(seg.itemIdx, seg.key, t0, left, used, seg.full, seg.bpm)
      Object.assign(next, { mode: seg.mode, stage: seg.stage, stageReps: seg.stageReps, round: seg.round, roundStart: next.playStart - (seg.playEnd - left - seg.roundStart) })
      this.segs = [next]
    }
    this.tick()
  }

  /** Pula para a próxima tonalidade; o tempo não usado não conta como praticado. */
  skip() {
    if (!this.running || this.finished) return
    const h = this.deps.heard()
    let seg: Segment
    let played: number
    if (this.paused) {
      seg = this.paused.seg
      played = seg.playEnd - seg.playStart - this.paused.left
      this.paused = null
    } else {
      this.accrue(h)
      seg = this.currentSeg(h)
      played = Math.min(Math.max(0, h - seg.playStart), seg.playEnd - seg.playStart)
    }
    this.lastHeard = h
    this.cues = []
    this.deps.out.cancel()
    const cut = { ...seg, playEnd: seg.playStart + played }
    const n = this.nextSpec(cut)
    // Na troca manual, o próximo treino continua no tom que o músico escolheu.
    if (this.plan[seg.itemIdx].manual && n?.itemIdx === seg.itemIdx) this.deps.onKeyDone(this.plan[seg.itemIdx].exerciseId, n.key)
    this.beginNextOrFinish(cut, this.deps.now() + 0.15)
    this.tick()
  }

  /** Troca o andamento já no próximo tempo; a frase recomeça do início. */
  setBpm(bpm: number) {
    if (this.paused) { this.paused.seg.bpm = bpm; return }
    if (this.running) this.restart((seg) => { seg.bpm = bpm })
  }

  /** Troca a figura já no próximo tempo. A progressão recomeça em 1 por tempo, no tempo que resta. */
  setFigure(mode: FigureMode) {
    for (const it of this.plan) if (it.exerciseId === this.plan[(this.paused?.seg ?? this.currentSeg(this.deps.heard())).itemIdx].exerciseId) it.figure = mode
    const apply = (seg: Segment, at: number) => { seg.mode = mode; seg.stage = 0; seg.stageReps = 0; seg.roundStart = at }
    if (this.paused) { apply(this.paused.seg, this.paused.seg.playEnd - this.paused.left); this.paused.seg.streak = 0; return }
    if (this.running) this.restart((seg, cut) => apply(seg, cut))
  }

  private restart(change: (seg: Segment, cut: number) => void) {
    const now = this.deps.now()
    const seg = this.currentSeg(this.deps.heard())
    // Trechos seguintes já montados usariam o andamento antigo: refaz.
    this.segs = [seg]
    this.cues = this.cues.filter((q) => q.time < seg.playEnd - EPS)
    seg.streak = 0
    const from = Math.max(now + 0.15, seg.playStart)
    let cut = seg.playStart
    const rep = seg.reps.find((r) => from >= r.start && from < r.end)
    if (rep) cut = rep.start + Math.ceil((from - rep.start) / (60 / rep.bpm) - EPS) * (60 / rep.bpm)
    else if (from > seg.playStart) cut = seg.nextRep
    seg.reps = seg.reps.filter((r) => r.start < cut - EPS)
    for (const r of seg.reps) if (r.end > cut + EPS) {
      r.end = cut
      r.steps = r.steps.filter((s) => s.time < cut - EPS)
      r.partial = true
    }
    seg.nextRep = cut
    change(seg, cut)
    this.cues = this.cues.filter((q) => q.kind === 'warn' || q.time < cut - EPS)
    this.tick()
  }

  /* ---------------- montagem dos trechos ---------------- */

  private beginItem(idx: number, t0: number) {
    const it = this.plan[idx]
    this.segs = [this.makeSegment(idx, it.key, t0, ...this.span(it, it.totalSeconds ?? NO_LIMIT, 0))]
  }

  /** Duração do trecho, tempo já usado do item, e se o tom terá o tempo cheio. */
  private span(it: PlanItem, left: number, used: number): [number, number, boolean] {
    const secs = it.manual ? left : Math.min(it.secondsPerKey, left)
    return [secs, used, !it.manual && secs >= it.secondsPerKey]
  }

  private beginNextOrFinish(seg: Segment, t0: number) {
    const n = this.nextSpec(seg)
    if (n) this.segs = [this.makeSegment(n.itemIdx, n.key, t0, ...n.span)]
    else this.finish()
  }

  private finish() {
    this.finished = true
    this.running = false
    this.cues = []
  }

  private makeSegment(itemIdx: number, key: number, t0: number, secs: number, usedBefore: number, full: boolean, bpm?: number): Segment {
    const b = bpm ?? this.deps.startBpm(this.plan[itemIdx].exerciseId, key)
    const beat = 60 / b
    const playStart = t0 + BEATS_PER_BAR * beat
    const playEnd = playStart + secs
    for (let i = 0; i < BEATS_PER_BAR; i++) this.cues.push({ kind: 'click', time: t0 + i * beat, accent: i === 0 })
    for (let s = 5; s >= 1; s--) if (secs > s) this.cues.push({ kind: 'warn', time: playEnd - s })
    return { itemIdx, key, t0, playStart, playEnd, usedBefore, full, bpm: b, streak: 0, nextRep: playStart, reps: [], mode: this.plan[itemIdx].figure, stage: 0, stageReps: 0, roundStart: playStart, round: 1, closed: false }
  }

  private nextSpec(seg: Segment) {
    const it = this.plan[seg.itemIdx]
    const used = seg.usedBefore + seg.playEnd - seg.playStart
    if (it.totalSeconds === null || used < it.totalSeconds - 0.5) {
      const left = it.totalSeconds === null ? NO_LIMIT : it.totalSeconds - used
      return { itemIdx: seg.itemIdx, key: nextInCircle(seg.key), span: this.span(it, left, used) }
    }
    const nx = this.plan[seg.itemIdx + 1]
    if (!nx) return null
    return { itemIdx: seg.itemIdx + 1, key: nx.key, span: this.span(nx, nx.totalSeconds ?? NO_LIMIT, 0) }
  }

  private repSeconds(seg: Segment, f?: Figure) {
    return (buildExercise(this.plan[seg.itemIdx].exerciseId, seg.key, f).beats * 60) / seg.bpm
  }

  /** Troca manual: no fim da frase mais próximo do tempo da volta, começa outra no mesmo tom. */
  private nextRound(seg: Segment) {
    const it = this.plan[seg.itemIdx]
    if (!it.manual || (seg.mode === 0 && (seg.stage < 2 || !seg.stageReps))) return
    const f = seg.mode === 0 ? FIGURES[seg.stage] : seg.mode
    if (seg.nextRep <= seg.roundStart + EPS || seg.nextRep - seg.roundStart + this.repSeconds(seg, f) / 2 < it.secondsPerKey - EPS) return
    seg.round++
    seg.roundStart = seg.nextRep
    seg.stage = 0
    seg.stageReps = 0
    if (it.raise && !this.opts.listen && !this.isOpen(seg) && seg.bpm < MAX_BPM) {
      seg.bpm = Math.min(MAX_BPM, seg.bpm + BPM_STEP)
      this.bpmUps++
    }
  }

  /** Figura da próxima repetição. A progressão divide o tempo da volta em três, sem cortar nem pular etapas. */
  private nextFigure(seg: Segment): Figure | undefined {
    if (seg.mode !== 0) return seg.mode
    const it = this.plan[seg.itemIdx]
    const total = it.manual ? it.secondsPerKey : seg.playEnd - seg.roundStart
    const middle = seg.nextRep - seg.roundStart + this.repSeconds(seg, FIGURES[seg.stage]) / 2
    if (seg.stage < 2 && seg.stageReps > 0 && middle >= (total * (seg.stage + 1)) / 3 - EPS) {
      seg.stage++
      seg.stageReps = 0
    }
    seg.stageReps++
    return FIGURES[seg.stage]
  }

  private isOpen(seg: { itemIdx: number }) { return !!exerciseById(this.plan[seg.itemIdx].exerciseId)?.open }

  private makeRep(seg: Segment) {
    this.nextRound(seg)
    const figure = this.nextFigure(seg)
    const ex = buildExercise(this.plan[seg.itemIdx].exerciseId, seg.key, figure)
    const beat = 60 / seg.bpm
    const start = seg.nextRep
    const end = start + ex.beats * beat
    const at = (b: number) => start + b * beat
    const inside = (t: number) => t < seg.playEnd - EPS
    const steps = ex.steps
      .filter((s) => inside(at(s.beat)))
      .map((s) => ({ time: at(s.beat), notes: s.notes.map((n): JudgedNote => ({ ...n, time: at(s.beat), state: 'pending' })) }))
    seg.reps.push({ start, end, bpm: seg.bpm, steps, partial: steps.length < ex.steps.length, open: this.isOpen(seg), figure, round: seg.round, roundStart: seg.roundStart, wrong: 0, done: false })
    seg.nextRep = end

    for (let b = 0; b < ex.beats; b++) {
      // O metrônomo bate na mesma figura das notas; o tempo continua mais forte que as subdivisões.
      for (let k = 0; k < (figure ?? 1); k++) {
        const time = at(b + k / (figure ?? 1))
        if (inside(time)) this.cues.push({ kind: 'click', time, accent: !k && b % BEATS_PER_BAR === 0, sub: k > 0 })
      }
    }
  }

  /* ---------------- laço principal ---------------- */

  /** Chamar a cada ~25-50 ms. */
  tick() {
    if (!this.running || this.paused) return
    const now = this.deps.now()
    const heard = this.deps.heard()
    this.accrue(heard)
    this.closeMisses(heard)
    this.finalizeReps(now)

    for (let guard = 0; guard < 64; guard++) {
      const seg = this.segs[this.segs.length - 1]
      const horizon = now + REP_AHEAD
      if (seg.nextRep < seg.playEnd - EPS) {
        if (seg.nextRep > horizon) break
        this.makeRep(seg)
      } else {
        const t0 = seg.playEnd + this.opts.restSeconds
        const n = this.nextSpec(seg)
        if (!n || t0 > horizon) break
        this.segs.push(this.makeSegment(n.itemIdx, n.key, t0, ...n.span))
      }
    }

    for (const s of this.segs) if (heard >= s.playEnd) this.closeSegment(s)
    while (this.segs.length > 1 && this.segs[1].t0 + 0.5 < heard) this.segs.shift()
    for (const s of this.segs) if (s.reps.length > 3) s.reps.splice(0, s.reps.length - 3)

    this.flushCues(now)

    const last = this.segs[this.segs.length - 1]
    if (heard >= last.playEnd + 0.25 && !this.nextSpec(last)) this.finish()
  }

  private flushCues(now: number) {
    const keep: Cue[] = []
    for (const q of this.cues.sort((a, b) => a.time - b.time)) {
      if (q.time > now + CUE_AHEAD) { keep.push(q); continue }
      if (q.time < now - 0.05) continue // travou demais: melhor omitir que tocar fora do tempo
      const t = Math.max(q.time, now)
      if (q.kind === 'click') this.deps.out.click(t, q.accent, !!q.sub)
      else this.deps.out.warn(t)
    }
    this.cues = keep
  }

  private accrue(heard: number) {
    if (!this.running || this.paused) return
    for (const s of this.segs) {
      const d = Math.min(heard, s.playEnd) - Math.max(this.lastHeard, s.playStart)
      if (d > 0) this.deps.onPractice(this.plan[s.itemIdx].exerciseId, d)
    }
    this.lastHeard = Math.max(this.lastHeard, heard)
  }

  private closeSegment(s: Segment) {
    if (s.closed) return
    s.closed = true
    const it = this.plan[s.itemIdx]
    if (s.full) this.deps.onKeyDone(it.exerciseId, nextInCircle(s.key))
  }

  /** Janela em que uma nota ainda pode ser associada a uma nota esperada. */
  private window() { return Math.max(0.18, this.opts.toleranceMs / 1000) }

  private closeMisses(heard: number) {
    if (!this.opts.listen) return
    const w = this.window()
    for (const s of this.segs) for (const r of s.reps) for (const st of r.open ? [] : r.steps) {
      if (st.time + w >= heard) continue
      for (const n of st.notes) if (n.state === 'pending') { n.state = 'miss'; this.counts.miss++ }
    }
  }

  private finalizeReps(now: number) {
    if (!this.opts.listen) return
    for (const s of this.segs) for (const r of s.reps) {
      if (r.open || r.done || now < Math.min(r.end, s.playEnd) - REP_AHEAD - 0.02) continue
      const notes = r.steps.flatMap((x) => x.notes)
      if (notes.some((n) => n.state === 'pending')) continue
      r.done = true
      if (r.partial) continue
      this.counts.reps++
      const clean = r.wrong === 0 && notes.every((n) => n.state === 'ok')
      if (!clean) { s.streak = 0; continue }
      this.counts.cleanReps++
      if (r.bpm !== s.bpm) continue
      s.streak++
      if (s.streak >= CLEAN_REPS_TO_ADVANCE) {
        this.deps.onBest(this.plan[s.itemIdx].exerciseId, s.key, s.bpm, s.mode ?? 0)
        s.streak = 0
        s.bpm = Math.min(MAX_BPM, s.bpm + BPM_STEP)
        this.bpmUps++
      }
    }
  }

  /* ---------------- entrada do músico ---------------- */

  /** `t` já convertido para o relógio de heard(). */
  noteOn(midi: number, t: number): Verdict {
    const v = this.judge(midi, t)
    this.pressed = new Map(this.pressed).set(midi, v)
    if (v !== 'free') this.lastVerdict = v
    return v
  }

  noteOff(midi: number) {
    const m = new Map(this.pressed)
    m.delete(midi)
    this.pressed = m
  }

  private judge(midi: number, t: number): Verdict {
    if (!this.running || this.paused || !this.opts.listen) return 'free'
    const w = this.window()
    const cur = this.segs.find((s) => t >= s.playStart - w && t < s.playEnd)
    if (cur && this.isOpen(cur)) return this.judgeOpen(cur, midi, t, w)
    let best: JudgedNote | null = null
    for (const s of this.segs) for (const r of s.reps) for (const st of r.open ? [] : r.steps) {
      if (Math.abs(st.time - t) > w) continue
      for (const n of st.notes) {
        if (n.midi !== midi || n.state !== 'pending') continue
        if (!best || Math.abs(n.time - t) < Math.abs(best.time - t)) best = n
      }
    }
    if (best) {
      const ms = (t - best.time) * 1000
      const state = Math.abs(ms) <= this.opts.toleranceMs + 1e-6 ? 'ok' : ms < 0 ? 'early' : 'late'
      best.state = state
      this.lastDelta = ms
      this.sumDelta += ms
      if (state === 'ok') this.counts.ok++
      else this.counts.timing++
      return state
    }
    const seg = cur
    if (!seg) return 'free' // contagem, pausa ou sobra depois do fim: não penaliza
    this.counts.wrong++
    this.lastDelta = null
    const rep = seg.reps.find((r) => !r.done && t < r.end - w) ?? seg.reps.find((r) => !r.done)
    if (rep) rep.wrong++
    else seg.streak = 0
    return 'wrong'
  }

  /** Improviso: só importa se a nota pertence à escala do acorde (na troca, vale a dos dois). */
  private judgeOpen(seg: Segment, midi: number, t: number, w: number): Verdict {
    const steps = seg.reps.flatMap((r) => r.steps.map((st, i) => ({ ...st, end: r.steps[i + 1]?.time ?? r.end })))
    const ok = steps.some((st) => t >= st.time - w && t < st.end + w && st.notes.some((n) => (n.midi - midi) % 12 === 0))
    this.lastDelta = null
    if (ok) this.counts.inScale++
    else this.counts.outScale++
    return ok ? 'ok' : 'wrong'
  }

  /* ---------------- estado para a tela ---------------- */

  private currentSeg(heard: number) {
    let cur = this.segs[0]
    for (const s of this.segs) if (s.t0 <= heard) cur = s
    return cur
  }

  snapshot(): Snapshot {
    const heard = this.deps.heard()
    const seg = this.paused?.seg ?? this.currentSeg(heard)
    const manual = this.plan[seg.itemIdx].manual
    const phase: Phase =
      this.finished ? 'done'
      : !this.running ? 'idle'
      : this.paused ? 'paused'
      : heard < seg.playStart ? 'countin'
      : heard < seg.playEnd ? 'play' : 'rest'

    const secs = seg.playEnd - seg.playStart
    const left = phase === 'done' ? 0
      : this.paused ? this.paused.left
      : Math.min(secs, Math.max(0, seg.playEnd - heard))
    const played = secs - left
    // Na troca manual o próximo tom é o que virá se o músico pular agora.
    const nx = this.nextSpec(manual && phase !== 'rest' ? { ...seg, playEnd: seg.playStart + played } : seg)
    // A próxima volta é montada um pouco antes de soar: até lá, a tela mostra a atual.
    const rep = phase === 'play' ? seg.reps.find((r) => heard >= r.start && heard < r.end) ?? null : null
    const ending = rep && rep.round < seg.round ? rep : null
    const segmentSeconds = manual ? Math.min(this.plan[seg.itemIdx].secondsPerKey, secs) : secs
    const secondsLeft = manual ? Math.max(0, Math.min(left, segmentSeconds, segmentSeconds - (seg.playStart + played - (ending ?? seg).roundStart))) : left

    // Na pausa entre tonalidades a tela já mostra a próxima.
    const show = phase === 'rest' && nx ? nx : seg
    const exerciseId = this.plan[show.itemIdx].exerciseId
    const first = (m?: FigureMode) => (m === 0 ? 1 : m)
    const figure = rep ? rep.figure
      : show !== seg ? first(this.plan[show.itemIdx].figure)
      : seg.mode === 0 ? FIGURES[seg.stage] : seg.mode
    const layout = buildExercise(exerciseId, show.key, figure)
    const stepStates = layout.steps.map((_, i): NoteState => rep?.steps[i] ? worst(rep.steps[i].notes.map((n) => n.state)) : 'pending')

    let targetStep = 0
    let expected: ExNote[] = layout.steps[0].notes
    const follow = !this.opts.listen || this.isOpen(show)
    if (phase === 'play' && follow) {
      // Metrônomo ou improviso: o modelo mostra o que deveria estar soando agora.
      rep?.steps.forEach((s, i) => { if (s.time <= heard + 0.02) targetStep = i })
      expected = layout.steps[targetStep].notes
    } else if (phase === 'play') {
      outer: for (const r of seg.reps) for (let i = 0; i < r.steps.length; i++) {
        const pend = r.steps[i].notes.filter((n) => n.state === 'pending')
        if (pend.length) { targetStep = r === rep || r.figure === figure ? i : 0; expected = pend; break outer }
      }
    }

    let beat = -1
    if (phase === 'countin' && heard >= seg.t0) beat = Math.floor((heard - seg.t0) / ((seg.playStart - seg.t0) / BEATS_PER_BAR) + EPS)
    else if (rep) beat = Math.floor((heard - rep.start) / (60 / rep.bpm) + EPS) % BEATS_PER_BAR

    const item = this.plan[seg.itemIdx]
    const itemLeft = item.totalSeconds === null ? null : phase === 'done' ? 0 : Math.max(0, item.totalSeconds - seg.usedBefore - played)
    const totalLeft = itemLeft === null ? null
      : phase === 'done' ? 0
      : this.plan.slice(seg.itemIdx + 1).reduce((s, x) => s + (x.totalSeconds ?? 0), itemLeft)
    const judged = this.counts.ok + this.counts.timing

    return {
      phase, exerciseId, key: show.key,
      nextKey: nx?.key ?? null,
      nextExerciseId: nx ? this.plan[nx.itemIdx].exerciseId : null,
      bpm: phase === 'rest' && nx ? this.deps.startBpm(exerciseId, show.key) : follow ? (ending ?? seg).bpm : rep?.bpm ?? seg.bpm,
      figure, streak: seg.streak, beat, round: manual ? (ending ?? seg).round : 0, secondsLeft, segmentSeconds,
      restLeft: phase === 'rest' && nx ? Math.max(0, seg.playEnd + this.opts.restSeconds - heard) : 0,
      stepStates, targetStep, expected,
      rep: rep ? { start: rep.start, end: rep.end } : null,
      pressed: this.pressed,
      lastDeltaMs: this.lastDelta, lastVerdict: this.lastVerdict,
      bpmUps: this.bpmUps,
      stats: { ...this.counts, meanMs: judged ? this.sumDelta / judged : null },
      itemIdx: seg.itemIdx, itemCount: this.plan.length, itemLeft, totalLeft,
    }
  }
}
