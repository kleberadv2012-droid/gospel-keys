import { intervalPc, keyboardName, parseInterval, pcOf, spell, tonicName, type Mode } from './theory'

export type Hand = 'L' | 'R'
/** `degree`: intervalo em relação à fundamental do acorde (ou à tônica, nos runs). */
export interface ExNote { midi: number; name: string; hand: Hand; degree?: string }
export interface ExStep { beat: number; dur: number; label: string; notes: ExNote[] }
export interface BuiltExercise {
  beats: number
  /** Notas ou acordes por tempo; o metrônomo bate junto. */
  perBeat?: number
  steps: ExStep[]
}

export interface Exercise {
  id: string
  module: number
  /** Tema escolhido pelo usuário (só nos exercícios dele). */
  theme?: string
  /** Improviso livre: vale qualquer nota da escala, em qualquer oitava e tempo. */
  open?: boolean
  /** Acordes ou pares que formam uma linha: a figura muda a velocidade em vez de repetir. */
  melodic?: boolean
  /** Escala: por padrão fica no mesmo tom até o músico pular. */
  scale?: boolean
  /** Vídeo de referência (só nos exercícios criados pelo usuário). */
  url?: string
  title: string
  formula: string
  hint: string
  mode: Mode
  defaultBpm: number
  build: (tonic: number) => BuiltExercise
}

/* ------------------------------------------------------------------ */
/* Descrição independente de tonalidade                                */
/* ------------------------------------------------------------------ */

export interface ChordSpec {
  /** Grau da fundamental em relação à tônica: '2', '#1', 'b2'… */
  root: string
  quality: string
  /** Baixo invertido (grau da tonalidade), ex.: I/5. */
  slash?: string
}
export interface StepSpec {
  beat: number
  dur: number
  chord: ChordSpec
  /** Esquerda: `at` = distância da primeira nota até a tônica; `v` = intervalos do acorde, subindo. */
  lh?: { at: number; v: string[] }
  /** Direita: intervalos do acorde, subindo. O encadeamento escolhe a oitava mais próxima. */
  rh?: string[]
}

const mod12 = (n: number) => ((n % 12) + 12) % 12

/** Empilha intervalos para cima a partir de uma nota de partida. */
function stack(first: number, rootOffset: number, tokens: string[]) {
  const out = [first]
  for (const t of tokens.slice(1)) {
    const prev = out[out.length - 1]
    const target = mod12(rootOffset + intervalPc(t))
    out.push(prev + (mod12(target - prev) || 12))
  }
  return out
}

/** Menor transposição ≡ tônica que deixa a nota mais grave em `lo` ou acima. */
function placeTonic(tonic: number, lowestOffset: number, lo: number) {
  let base = tonic
  while (base + lowestOffset < lo) base += 12
  while (base + lowestOffset - 12 >= lo) base -= 12
  return base
}

export function buildChords(
  specs: StepSpec[],
  beats: number,
  opts: { loL?: number; loR?: number } = {},
) {
  const { loL = 36, loR = 60 } = opts
  return (tonic: number): BuiltExercise => {
    const key = tonicName(tonic, 'major')
    let prevBottom: number | null = null
    const raw = specs.map((s) => {
      const rootOff = intervalPc(s.chord.root)
      const l = s.lh ? stack(s.lh.at, rootOff, s.lh.v) : []
      let r: number[] = []
      if (s.rh) {
        const target = mod12(rootOff + intervalPc(s.rh[0]))
        const bottom: number =
          prevBottom === null ? target : prevBottom + (mod12(target - prevBottom + 6) - 6)
        prevBottom = bottom
        r = stack(bottom, rootOff, s.rh)
      }
      return { s, l, r }
    })
    const allL = raw.flatMap((x) => x.l)
    const allR = raw.flatMap((x) => x.r)
    const baseL = allL.length ? placeTonic(tonic, Math.min(...allL), loL) : 0
    const maxL = allL.length ? baseL + Math.max(...allL) : 0
    const baseR = allR.length ? placeTonic(tonic, Math.min(...allR), Math.max(loR, maxL + 1)) : 0

    const steps = raw.map(({ s, l, r }): ExStep => {
      const root = spell(key, s.chord.root)
      const name = (t: string) => keyboardName(spell(root, t))
      return {
        beat: s.beat,
        dur: s.dur,
        label: root + s.chord.quality + (s.chord.slash ? '/' + spell(key, s.chord.slash) : ''),
        notes: [
          ...l.map((o, i): ExNote => ({ midi: baseL + o, name: name(s.lh!.v[i]), hand: 'L', degree: s.lh!.v[i] })),
          ...r.map((o, i): ExNote => ({ midi: baseR + o, name: name(s.rh![i]), hand: 'R', degree: s.rh![i] })),
        ],
      }
    })
    return { beats, steps }
  }
}

/** Acorde só de mão esquerda (rootless): reaproveita o encadeamento e troca a mão. */
export function rootless(chords: [ChordSpec, string[]][]) {
  const times = [[0, 2], [2, 2], [4, 4]]
  const specs = chords.map(([chord, rh], i) => ({ beat: times[i][0], dur: times[i][1], chord, rh }))
  const inner = buildChords(specs, 8, {
    loR: 50,
  })
  return (tonic: number): BuiltExercise => {
    const b = inner(tonic)
    return { ...b, steps: b.steps.map((s) => ({ ...s, notes: s.notes.map((n) => ({ ...n, hand: 'L' as Hand })) })) }
  }
}

/** Linha melódica em colcheias; a última nota é sustentada. */
export function buildRun(line: [string, number][], beats: number, mode: Mode, opts: { lo: number; bothHands?: boolean }) {
  return (tonic: number): BuiltExercise => {
    const key = tonicName(tonic, mode)
    const offs = line.map(([t, oct]) => parseInterval(t).semis + 12 * oct)
    const base = placeTonic(tonic, Math.min(...offs), opts.lo)
    const steps = line.map(([t], i): ExStep => {
      const midi = base + offs[i]
      const name = keyboardName(spell(key, t))
      const last = i === line.length - 1
      return {
        beat: i / 2,
        dur: last ? Math.min(2, beats - i / 2) : 0.5,
        label: name,
        notes: [
          ...(opts.bothHands ? [{ midi: midi - 12, name, hand: 'L' as Hand, degree: t }] : []),
          { midi, name, hand: 'R' as Hand, degree: t },
        ],
      }
    })
    return { beats, steps }
  }
}

/** Sobe pela escala `octaves` oitavas completas e volta, terminando na tônica. */
export function upAndDown(scale: string[], octaves: number): [string, number][] {
  const at = (i: number): [string, number] => [scale[i % scale.length], Math.floor(i / scale.length)]
  const up = Array.from({ length: scale.length * octaves + 1 }, (_, i) => at(i))
  return [...up, ...up.slice(0, -1).reverse()]
}

export const oct = ['1', '1']
export const c = (root: string, quality: string, slash?: string): ChordSpec => ({ root, quality, slash })

/** Voicing com posição exata: `l`/`r` = [distância da nota mais grave até a tônica, ...intervalos do acorde]. */
export interface VoicingSpec { beat: number; dur: number; chord: ChordSpec; l?: [number, ...string[]]; r?: [number, ...string[]]; label?: 'notes' }

/** Ao contrário de buildChords, não escolhe oitavas: usado quando a inversão é o assunto. */
export function buildVoicings(specs: VoicingSpec[], beats: number, lo: number, mode: Mode = 'major') {
  return (tonic: number): BuiltExercise => {
    const key = tonicName(tonic, mode)
    const raw = specs.map((s) => {
      const off = intervalPc(s.chord.root)
      const side = (x: VoicingSpec['l'], hand: Hand) => {
        if (!x) return []
        const [at, ...v] = x as [number, ...string[]]
        return stack(at, off, v).map((o, i) => ({ o, t: v[i], hand }))
      }
      return { s, notes: [...side(s.l, 'L'), ...side(s.r, 'R')] }
    })
    const base = placeTonic(tonic, Math.min(...raw.flatMap((x) => x.notes.map((n) => n.o))), lo)
    return {
      beats,
      steps: raw.map(({ s, notes }): ExStep => {
        const root = spell(key, s.chord.root)
        const built = notes.map(({ o, t, hand }): ExNote => ({ midi: base + o, name: keyboardName(spell(root, t)), hand, degree: t }))
        return {
          beat: s.beat, dur: s.dur, notes: built,
          label: s.label === 'notes' ? built.map((n) => n.name).join(' + ')
            : root + s.chord.quality + (s.chord.slash ? '/' + spell(key, s.chord.slash) : ''),
        }
      }),
    }
  }
}

/**
 * Frase de mão direita sobre acordes. "b3 +5 -1*2": sinal = direção até a próxima
 * nota (a mais próxima daquele grau), *n = duração em colcheias (padrão 1).
 */
export function buildLine(parts: [ChordSpec, string][], beats: number, lo = 57) {
  return (tonic: number): BuiltExercise => {
    const key = tonicName(tonic, 'major')
    let cur: number | null = null
    let beat = 0
    const raw: (Omit<ExStep, 'notes'> & { off: number; name: string; degree: string })[] = []
    for (const [chord, text] of parts) {
      const root = spell(key, chord.root)
      for (const tok of text.trim().split(/\s+/)) {
        const m = /^([+-]?)([b#]*\d+)(?:\*(\d+))?$/.exec(tok)
        if (!m || (cur === null) !== (m[1] === '')) throw new Error(`Frase inválida: ${tok}`)
        const target = mod12(intervalPc(chord.root) + intervalPc(m[2]))
        cur = cur === null ? target : m[1] === '+' ? cur + (mod12(target - cur) || 12) : cur - (mod12(cur - target) || 12)
        const dur = Number(m[3] ?? 1) / 2
        raw.push({ beat, dur, label: root + chord.quality, off: cur, name: keyboardName(spell(root, m[2])), degree: m[2] })
        beat += dur
      }
    }
    const base = placeTonic(tonic, Math.min(...raw.map((n) => n.off)), lo)
    return { beats, steps: raw.map(({ off, name, degree, ...s }) => ({ ...s, notes: [{ midi: base + off, name, hand: 'R', degree }] })) }
  }
}

/** Improviso: um compasso por acorde, com as notas permitidas (graus do acorde ou da tonalidade). */
export function buildOpen(bars: [ChordSpec, string][], relativeTo: 'chord' | 'key', mode: Mode = 'major') {
  return (tonic: number): BuiltExercise => {
    const key = tonicName(tonic, mode)
    return {
      beats: bars.length * 4,
      steps: bars.map(([chord, scale], i): ExStep => {
        const root = spell(key, chord.root)
        const from = relativeTo === 'chord' ? root : key
        const base = 60 + pcOf(from)
        return {
          beat: i * 4, dur: 4, label: root + chord.quality,
          notes: scale.split(' ').map((t): ExNote => ({ midi: base + intervalPc(t), name: keyboardName(spell(from, t)), hand: 'R', degree: t })),
        }
      }),
    }
  }
}
