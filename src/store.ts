import { parseCustom, toExercise, type CustomExercise } from './music/custom'
import { exerciseById, setCustomExercises } from './music/exercises'
import { isFigureMode, isPhrase, type FigureMode } from './music/figures'
import type { PlanItem } from './engine/session'

/** Estado persistido em localStorage. */

export interface Settings {
  clickVolume: number
  /** Corrigir pelo MIDI quando houver teclado ligado. */
  correction: boolean
  toleranceMs: number
  latencyMs: number
  restSeconds: number
  /** Partir do melhor BPM da tonalidade (true) ou sempre do BPM inicial. */
  startFromBest: boolean
}
export interface ExerciseConfig {
  bpm: number
  secondsPerKey: number
  key: number
  figure: FigureMode
  /** Só troca de tonalidade quando o músico manda. */
  manual: boolean
  /** Só metrônomo: +10 BPM a cada minuto. */
  raise: boolean
}
export interface RoutineItem { id: string; exerciseId: string; minutes: number }
export interface BestEntry { bpm: number; date: string }
export interface Data {
  settings: Settings
  exercises: Record<string, ExerciseConfig>
  routine: RoutineItem[]
  /** exercício → "tonalidade:figura" → melhor BPM; com ":s" no fim, avaliado pelo próprio músico */
  best: Record<string, Record<string, BestEntry>>
  /** dia (AAAA-MM-DD) → exercício → segundos */
  practice: Record<string, Record<string, number>>
  custom: CustomExercise[]
}

export const STORAGE_KEY = 'gospel-keys:v1'
export const SECONDS_OPTIONS = [30, 60, 120, 180, 300]

export const DEFAULT_SETTINGS: Settings = {
  clickVolume: 0.7, correction: true, toleranceMs: 60, latencyMs: 0,
  restSeconds: 0, startFromBest: true,
}
const defaultConfig = (id: string): ExerciseConfig => ({
  bpm: exerciseById(id)?.defaultBpm ?? 60, secondsPerKey: 60, key: 0, figure: 0, manual: !!exerciseById(id)?.scale, raise: true,
})
const defaults = (): Data => ({
  settings: { ...DEFAULT_SETTINGS },
  exercises: {},
  routine: [
    { id: 'a', exerciseId: '251-rootless-a', minutes: 12 },
    { id: 'b', exerciseId: 'run-65321', minutes: 12 },
  ],
  best: {},
  practice: {},
  custom: [],
})

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

const isPositive = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0
const isDay = (x: unknown): x is string => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x)

function legacyFigure(d: Data, id: string): FigureMode {
  const own = d.custom.find((c) => c.id === id && c.steps.length)
  const ex = own ? toExercise(own) : exerciseById(id)
  return ex && isPhrase(ex.build(0), ex.melodic) ? 2 : 1
}

/** Lê os dados salvos, completando o que faltar. Lança erro se o JSON estiver corrompido. */
export function parseData(raw: string | null): Data {
  const d = defaults()
  if (!raw) return d
  const j: unknown = JSON.parse(raw)
  if (!isObj(j)) throw new Error('formato inesperado')
  if (Array.isArray(j.custom)) d.custom = j.custom.map(parseCustom).filter((c) => c !== null)
  const known = new Set(d.custom.filter((c) => c.steps.length).map((c) => c.id))
  if (isObj(j.settings)) {
    for (const k of Object.keys(d.settings) as (keyof Settings)[]) {
      if (typeof j.settings[k] === typeof d.settings[k]) (d.settings as unknown as Record<string, unknown>)[k] = j.settings[k]
    }
  }
  if (isObj(j.exercises)) d.exercises = j.exercises as Data['exercises']
  if (Array.isArray(j.routine)) d.routine = (j.routine as RoutineItem[]).filter((r) => r && (exerciseById(r.exerciseId) || known.has(r.exerciseId)) && r.minutes > 0)
  if (isObj(j.best)) {
    for (const [id, keys] of Object.entries(j.best)) if (isObj(keys)) {
      for (const [k0, b] of Object.entries(keys)) {
        // Até a v1.2 o BPM não dizia a figura: frases eram em colcheias, acordes soavam uma vez.
        const k = k0.includes(':') ? k0 : `${k0}:${legacyFigure(d, id)}`
        if (/^([0-9]|1[01]):[0124](:s)?$/.test(k) && isObj(b) && isPositive(b.bpm) && b.bpm > (d.best[id]?.[k]?.bpm ?? 0)) (d.best[id] ??= {})[k] = { bpm: b.bpm, date: isDay(b.date) ? b.date : dayKey() }
      }
    }
  }
  if (isObj(j.practice)) {
    for (const [day, rows] of Object.entries(j.practice)) if (isDay(day) && isObj(rows)) {
      for (const [id, s] of Object.entries(rows)) if (isPositive(s)) (d.practice[day] ??= {})[id] = s
    }
  }
  return d
}

function load(): Data {
  const raw = localStorage.getItem(STORAGE_KEY)
  try {
    return parseData(raw)
  } catch {
    // Guarda uma cópia do que não deu para ler em vez de sobrescrever em silêncio.
    if (raw) localStorage.setItem(`${STORAGE_KEY}:corrompido`, raw)
    return defaults()
  }
}

const register = (d: Data) => setCustomExercises(d.custom.filter((c) => c.steps.length).map(toExercise))

let data = load()
register(data)
let saveError = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((f) => f())

export const getData = () => data
export const hasSaveError = () => saveError
export function subscribeStore(f: () => void) {
  listeners.add(f)
  return () => void listeners.delete(f)
}
// Outra aba gravou: recarrega para não sobrescrever o histórico dela.
window.addEventListener('storage', (e) => {
  if (e.key === STORAGE_KEY) { data = load(); register(data); emit() }
})

function commit(next: Data) {
  if (next.custom !== data.custom) register(next)
  data = next
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    saveError = false
  } catch {
    saveError = true
  }
  emit()
}

export const configOf = (d: Data, id: string): ExerciseConfig => {
  const { cycle, ...saved } = (d.exercises[id] ?? {}) as Partial<ExerciseConfig> & { cycle?: boolean }
  // Até a v1.3 havia "tonalidade fixa" (cycle: false): virou a troca manual.
  const c = { ...defaultConfig(id), ...(cycle === false && { manual: true }), ...saved }
  return isFigureMode(c.figure) ? c : { ...c, figure: 0 }
}
const bestKey = (key: number, figure: FigureMode, self: boolean) => `${key}:${figure}${self ? ':s' : ''}`
/** `self`: o avaliado pelo músico, sem MIDI. Nunca serve de BPM de partida. */
export const bestOf = (d: Data, id: string, key: number, figure: FigureMode, self = false): BestEntry | undefined => d.best[id]?.[bestKey(key, figure, self)]

export const updateSettings = (s: Partial<Settings>) => commit({ ...data, settings: { ...data.settings, ...s } })
export const updateExercise = (id: string, c: Partial<ExerciseConfig>) =>
  commit({ ...data, exercises: { ...data.exercises, [id]: { ...configOf(data, id), ...c } } })
export const updateRoutine = (routine: RoutineItem[]) => commit({ ...data, routine })
export const clearHistory = () => commit({ ...data, best: {}, practice: {} })

export function dayKey(d = new Date()) {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function recordBest(id: string, key: number, bpm: number, figure: FigureMode, self = false) {
  if ((bestOf(data, id, key, figure, self)?.bpm ?? 0) >= bpm) return
  commit({ ...data, best: { ...data.best, [id]: { ...data.best[id], [bestKey(key, figure, self)]: { bpm, date: dayKey() } } } })
}

export function addPractice(id: string, seconds: number) {
  if (!(seconds > 0)) return
  const day = dayKey()
  const today = data.practice[day] ?? {}
  commit({ ...data, practice: { ...data.practice, [day]: { ...today, [id]: (today[id] ?? 0) + seconds } } })
}

export function startBpmFor(d: Data, id: string, key: number) {
  const best = d.settings.startFromBest ? bestOf(d, id, key, configOf(d, id).figure)?.bpm : undefined
  return best ?? configOf(d, id).bpm
}

export function freePlan(d: Data, id: string): PlanItem[] {
  return [{ exerciseId: id, ...pick(configOf(d, id)), totalSeconds: null }]
}
const pick = ({ secondsPerKey, key, figure, manual, raise }: ExerciseConfig) => ({ secondsPerKey, key, figure, manual, raise })

/** Se o mesmo exercício aparece duas vezes, a segunda continua o ciclo de onde a primeira parou. */
export function routinePlan(d: Data): PlanItem[] {
  const next: Record<string, number> = {}
  return d.routine.map((r) => {
    const cfg = pick(configOf(d, r.exerciseId))
    const key = next[r.exerciseId] ?? cfg.key
    const totalSeconds = r.minutes * 60
    if (!cfg.manual) next[r.exerciseId] = (key + 5 * Math.floor(totalSeconds / cfg.secondsPerKey)) % 12
    return { exerciseId: r.exerciseId, ...cfg, key, totalSeconds }
  })
}

export function saveCustom(c: CustomExercise) {
  const exists = data.custom.some((x) => x.id === c.id)
  // Sem notas não há o que praticar: sai da rotina.
  const routine = c.steps.length ? data.routine : data.routine.filter((r) => r.exerciseId !== c.id)
  commit({ ...data, routine, custom: exists ? data.custom.map((x) => (x.id === c.id ? c : x)) : [...data.custom, c] })
}
/** Apaga o exercício e os melhores BPMs dele. O tempo praticado continua no histórico. */
export function deleteCustom(id: string) {
  const { [id]: _best, ...best } = data.best
  const { [id]: _cfg, ...exercises } = data.exercises
  commit({ ...data, best, exercises, routine: data.routine.filter((r) => r.exerciseId !== id), custom: data.custom.filter((c) => c.id !== id) })
}

export const exportData = () => JSON.stringify({ app: 'gospel-keys', ...data }, null, 1)

/**
 * Junta um backup ao que já existe. BPM e tempo ficam com o maior valor, então
 * importar o mesmo arquivo duas vezes não duplica nada. No resto, vale o arquivo.
 */
export function mergeData(cur: Data, inc: Data): Data {
  const best = structuredClone(cur.best)
  for (const [id, keys] of Object.entries(inc.best)) for (const [k, b] of Object.entries(keys)) {
    if (b.bpm > (best[id]?.[k]?.bpm ?? 0)) (best[id] ??= {})[k] = b
  }
  const practice = structuredClone(cur.practice)
  for (const [day, rows] of Object.entries(inc.practice)) for (const [id, s] of Object.entries(rows)) {
    const d = (practice[day] ??= {})
    d[id] = Math.max(d[id] ?? 0, s)
  }
  const ids = new Set(inc.custom.map((c) => c.id))
  return {
    settings: inc.settings, routine: inc.routine, best, practice,
    exercises: { ...cur.exercises, ...inc.exercises },
    custom: [...cur.custom.filter((c) => !ids.has(c.id)), ...inc.custom],
  }
}

/** Lança erro se o arquivo não for um backup deste app. */
export function importData(raw: string) {
  const j: unknown = JSON.parse(raw)
  if (!isObj(j) || j.app !== 'gospel-keys') throw new Error('não é um backup do Gospel Keys')
  commit(mergeData(data, parseData(raw)))
}
