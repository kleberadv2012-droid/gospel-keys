import * as audio from './audio/audio'
import { MAX_BPM, SessionEngine, type PlanItem, type Rating, type Snapshot } from './engine/session'
import type { FigureMode } from './music/figures'
import { connectMidi, getMidiState } from './midi/midi'
import {
  addPractice, configOf, getData, recordBest, startBpmFor, subscribeStore, updateExercise,
} from './store'

/** Liga MIDI, áudio, motor e armazenamento, e publica o estado para o React. */

export interface LiveState {
  snapshot: Snapshot | null
  /** Notas pressionadas fora de uma sessão. */
  free: ReadonlySet<number>
  error: string | null
  /** A sessão atual corrige pelo MIDI? */
  listening: boolean
}

let state: LiveState = { snapshot: null, free: new Set(), error: null, listening: false }
let engine: SessionEngine | null = null
let unsubTick: (() => void) | null = null
let wake: WakeLockSentinel | null = null
const listeners = new Set<() => void>()

function set(p: Partial<LiveState>) {
  state = { ...state, ...p }
  listeners.forEach((f) => f())
}
export const getLive = () => state
export function subscribeLive(f: () => void) {
  listeners.add(f)
  return () => void listeners.delete(f)
}

/* ---- tempo praticado: acumula e grava a cada 5 s ---- */
const pending = new Map<string, number>()
let lastFlush = 0
function flushPractice() {
  pending.forEach((s, id) => addPractice(id, s))
  pending.clear()
  lastFlush = performance.now()
}
window.addEventListener('pagehide', flushPractice)

/** Sem teclado ligado (ex.: no celular), o app vira metrônomo + cronômetro + modelo. */
export const canListen = () => getData().settings.correction && getMidiState().devices.length > 0

const engineOptions = () => {
  const { toleranceMs, restSeconds } = getData().settings
  return { toleranceMs, restSeconds }
}

function applySettings() {
  const s = getData().settings
  audio.configureAudio({ click: s.clickVolume, latencyMs: s.latencyMs })
  engine?.setOptions(engineOptions())
}
subscribeStore(applySettings)
applySettings()

/** O teclado MIDI não conta como atividade para o macOS: sem isso a tela apaga no meio do treino. */
async function keepAwake(on: boolean) {
  try {
    if (on && !wake) wake = await navigator.wakeLock?.request('screen')
    else if (!on) { await wake?.release(); wake = null }
  } catch { wake = null }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && engine?.isRunning) { wake = null; void keepAwake(true); void audio.startAudio().catch(() => {}) }
})

function step() {
  if (!engine) return
  engine.tick()
  if (performance.now() - lastFlush > 5000) flushPractice()
  const snapshot = engine.snapshot()
  if (snapshot.phase === 'done') {
    endLoop()
    audio.stopAudio()
    set({ snapshot })
  } else set({ snapshot })
}
function endLoop() {
  unsubTick?.()
  unsubTick = null
  flushPractice()
  void keepAwake(false)
}

export async function startSession(plan: PlanItem[]) {
  try {
    await audio.startAudio()
  } catch {
    return set({ error: 'Não foi possível iniciar o áudio. Confira a saída de som do Mac e tente de novo.' })
  }
  if (engine?.isRunning) engine.stop()
  endLoop()
  const listening = canListen()
  engine = new SessionEngine(plan, { ...engineOptions(), listen: listening }, {
    now: audio.now,
    heard: audio.heard,
    out: audio.sessionOut,
    startBpm: (id, key) => (listening ? startBpmFor(getData(), id, key) : configOf(getData(), id).bpm),
    onBest: recordBest,
    onSelfBest: (id, key, bpm, figure) => recordBest(id, key, bpm, figure, true),
    onPractice: (id, s) => pending.set(id, (pending.get(id) ?? 0) + s),
    onKeyDone: (id, key) => updateExercise(id, { key }),
  })
  engine.start()
  lastFlush = performance.now()
  unsubTick = audio.onTick(step)
  void keepAwake(true)
  set({ snapshot: engine.snapshot(), error: null, listening, free: new Set() })
}

/** Só no modo metrônomo. Tocando, vale só para o treino atual, porque ali o BPM sobe sozinho; parado, muda o BPM inicial. */
export function changeBpm(exerciseId: string, delta: number) {
  const cfg = configOf(getData(), exerciseId)
  const session = engine?.isRunning
  const bpm = Math.min(Math.min(240, MAX_BPM), Math.max(30, (session ? engine!.snapshot().bpm : cfg.bpm) + delta))
  if (!session) updateExercise(exerciseId, { bpm })
  if (engine?.isRunning) { engine.setBpm(bpm); set({ snapshot: engine.snapshot() }) }
}

export function rateRound(rating: Rating) {
  if (!engine) return
  engine.rate(rating)
  set({ snapshot: engine.snapshot() })
}

export function changeFigure(exerciseId: string, figure: FigureMode) {
  updateExercise(exerciseId, { figure })
  if (engine?.isRunning) { engine.setFigure(figure); set({ snapshot: engine.snapshot() }) }
}

export function stopSession() {
  if (engine?.isRunning) engine.stop()
  engine = null
  endLoop()
  audio.stopAudio()
  set({ snapshot: null })
}
export async function togglePause() {
  if (!engine) return
  if (engine.snapshot().phase === 'paused') {
    // Ligação ou tela bloqueada podem ter suspendido o áudio no celular.
    await audio.startAudio().catch(() => {})
    engine.resume()
    void keepAwake(true)
  }
  else { engine.pause(); flushPractice(); void keepAwake(false) }
  set({ snapshot: engine.snapshot() })
}
export function skipKey() {
  if (!engine) return
  engine.skip()
  step()
}

/* ---- entrada de notas (MIDI ou mouse) ---- */
const noteListeners = new Set<(midi: number, perfTime: number) => void>()
/** Usado pela captura de exercícios. */
export function onNote(f: (midi: number, perfTime: number) => void) {
  noteListeners.add(f)
  return () => void noteListeners.delete(f)
}

export const input = {
  noteOn(midi: number, perfTime: number) {
    if (engine && audio.audioReady()) {
      engine.noteOn(midi, audio.playedAt(perfTime))
      set({ snapshot: engine.snapshot() })
    } else set({ free: new Set(state.free).add(midi) })
    noteListeners.forEach((f) => f(midi, perfTime))
  },
  noteOff(midi: number) {
    if (engine) { engine.noteOff(midi); set({ snapshot: engine.snapshot() }) }
    if (state.free.has(midi)) {
      const free = new Set(state.free)
      free.delete(midi)
      set({ free })
    }
  },
}

export const initMidi = () => connectMidi(input)
