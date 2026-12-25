import { beforeEach, describe, expect, it } from 'vitest'
import { buildExercise } from '../music/exercises'
import { SessionEngine, type EngineOptions, type PlanItem } from './session'

let t = 0
let clicks: { time: number; accent: boolean }[]
let subs: number[]
let self: string[]
let warns: number[]
let best: Record<string, number>
let practice: Record<string, number>
let keysDone: number[]

const EX = '251-rootless-a'
const item = (o: Partial<PlanItem> = {}): PlanItem => ({ exerciseId: EX, secondsPerKey: 60, key: 0, totalSeconds: null, ...o })

function make(plan: PlanItem[], opts: Partial<EngineOptions> = {}, bpm = 120) {
  return new SessionEngine(plan, { listen: true, toleranceMs: 60, restSeconds: 0, ...opts }, {
    now: () => t + 0.03, // 30 ms de latência de saída
    heard: () => t,
    out: { click: (time, accent, sub) => sub ? subs.push(time) : clicks.push({ time, accent }), warn: (x) => warns.push(x), cancel() {} },
    startBpm: (id, k) => best[`${id}:${k}`] ?? bpm,
    onBest: (id, k, b) => { best[`${id}:${k}`] = Math.max(b, best[`${id}:${k}`] ?? 0) },
    onSelfBest: (id, k, b, f) => self.push(`${id}:${k}:${b}:${f}`),
    onPractice: (id, s) => { practice[id] = (practice[id] ?? 0) + s },
    onKeyDone: (_, k) => keysDone.push(k),
  })
}
beforeEach(() => { t = 0; clicks = []; subs = []; self = []; warns = []; best = {}; practice = {}; keysDone = [] })

/** Avança o relógio; o robô toca o que se espera com o atraso `off(s)`. null = não toca. */
function run(e: SessionEngine, until: number, off: number | null = 0) {
  const played = new Set<string>()
  while (t < until && e.isRunning) {
    t += 0.01
    e.tick()
    if (off === null) continue
    const s = e.snapshot()
    if (s.phase !== 'play' || !s.rep) continue
    const beat = 60 / s.bpm
    buildExercise(s.exerciseId, s.key).steps.forEach((st, i) => {
      const at = s.rep!.start + st.beat * beat + off
      const id = `${s.rep!.start}:${i}`
      if (at <= t && at > t - 0.05 && !played.has(id)) {
        played.add(id)
        for (const n of st.notes) { e.noteOn(n.midi, at); e.noteOff(n.midi) }
      }
    })
  }
}

/** Sequência "tom:figura:BPM" do que soou. */
function trace(e: SessionEngine, until: number) {
  const seen: string[] = []
  while (t < until) {
    run(e, t + 0.05, null)
    const s = e.snapshot()
    const v = `${s.key}:${s.figure}:${s.bpm}`
    if (s.rep && t - s.rep.start > 0.5 && seen.at(-1) !== v) seen.push(v)
  }
  return seen
}

describe('SessionEngine', () => {
  it('conta 1 compasso antes de começar', () => {
    const e = make([item()]); e.start()
    run(e, 1, null)
    expect(e.snapshot().phase).toBe('countin')
    run(e, 2.3, null)
    expect(e.snapshot().phase).toBe('play')
    expect(clicks[0].accent).toBe(true)
    expect(clicks[4].time - clicks[0].time).toBeCloseTo(2, 5)
    expect(clicks[4].accent).toBe(true)
  })

  it('sobe 4 BPM após 3 repetições limpas e grava o melhor BPM', () => {
    const e = make([item()]); e.start()
    run(e, 2.2 + 4 * 3 + 0.5) // 8 tempos a 120 = 4 s
    expect(e.snapshot().bpm).toBe(124)
    expect(best[`${EX}:0`]).toBe(120)
    expect(e.snapshot().stats).toMatchObject({ wrong: 0, miss: 0, timing: 0, cleanReps: 3 })
  })

  it('ao trocar de tonalidade, volta ao BPM de partida daquela tonalidade', () => {
    best[`${EX}:5`] = 84
    const e = make([item({ secondsPerKey: 30 })]); e.start()
    run(e, 30)
    expect(e.snapshot().bpm).toBeGreaterThan(120)
    run(e, 33)
    const s = e.snapshot()
    expect(s).toMatchObject({ key: 5, bpm: 84, phase: 'countin' })
    expect(keysDone).toEqual([5])
  })

  it('aplica a tolerância: 50 ms passa, 80 ms não', () => {
    let e = make([item()]); e.start(); run(e, 15, 0.05)
    expect(e.snapshot().stats.timing).toBe(0)
    expect(e.snapshot().stats.meanMs).toBeCloseTo(50, 0)
    expect(e.snapshot().bpm).toBe(124)
    t = 0; e = make([item()]); e.start(); run(e, 15, 0.08)
    expect(e.snapshot().stats.ok).toBe(0)
    expect(e.snapshot().bpm).toBe(120)
    expect(e.snapshot().lastVerdict).toBe('late')
  })

  it('nota adiantada antes do início da próxima repetição é reconhecida', () => {
    const e = make([item()]); e.start()
    run(e, 6.18 - 0.05, null)
    const first = buildExercise(EX, 0).steps[0].notes[0].midi
    expect(e.noteOn(first, 6.18 - 0.05)).toBe('ok')
  })

  it('nota errada suja a repetição e zera a sequência', () => {
    const e = make([item()]); e.start()
    run(e, 2.18 + 8 + 1)
    expect(e.snapshot().streak).toBe(2)
    expect(e.noteOn(100, t)).toBe('wrong')
    run(e, 2.18 + 12.2)
    expect(e.snapshot()).toMatchObject({ streak: 0, bpm: 120 })
  })

  it('sem tocar nada: tudo vira nota perdida e nada é penalizado na contagem', () => {
    const e = make([item()]); e.start()
    run(e, 0.5, null)
    expect(e.noteOn(100, t)).toBe('free')
    run(e, 7, null)
    expect(e.snapshot().stats.miss).toBeGreaterThanOrEqual(12)
    expect(e.snapshot().stats.wrong).toBe(0)
  })

  it('avisa nos últimos 5 segundos e respeita a pausa entre tonalidades', () => {
    const e = make([item({ secondsPerKey: 30 })], { restSeconds: 10 }); e.start()
    const end = 0.18 + 2 + 30
    run(e, end + 5, null)
    expect(warns.map((w) => Math.round(end - w))).toEqual([5, 4, 3, 2, 1])
    expect(e.snapshot()).toMatchObject({ phase: 'rest', key: 5 })
    expect(clicks.filter((c) => c.time > end - 0.001).length).toBe(0)
    run(e, end + 10.5, null)
    expect(e.snapshot().phase).toBe('countin')
  })

  it('completa o ciclo das 12 tonalidades', () => {
    const e = make([item({ secondsPerKey: 30 })]); e.start()
    const seen: number[] = []
    while (t < 12 * 32 - 1) { run(e, t + 1, null); const k = e.snapshot().key; if (seen.at(-1) !== k) seen.push(k) }
    expect(seen).toEqual([0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7])
  })

  it('só metrônomo, troca manual: voltas de 1 min no mesmo tom, 1-2-4, com 2 compassos de contagem e +10 BPM', () => {
    const e = make([item({ exerciseId: 'modo-dorico', figure: 0, manual: true, raise: true, key: 3 })], { listen: false }, 70); e.start()
    const seen = trace(e, 200)
    expect(seen.slice(0, 7)).toEqual(['3:1:70', '3:2:70', '3:4:70', '3:1:80', '3:2:80', '3:4:80', '3:1:90'])
    const gaps = clicks.slice(1).map((c, i) => c.time - clicks[i].time)
    expect(Math.max(...gaps)).toBeLessThan(60 / 70 + 0.01)
    expect(Math.min(...gaps)).toBeGreaterThan(60 / 101)
    expect(warns).toEqual([])
    expect(keysDone).toEqual([])
    expect(self).toEqual([])
    e.skip()
    expect(e.snapshot()).toMatchObject({ key: 8, bpm: 70, round: 1, phase: 'countin', nextKey: 1, review: null })
    expect(keysDone).toEqual([8])
  })
  it('só metrônomo, troca automática: +10 BPM por minuto, atravessando os tons', () => {
    const bpms = (secondsPerKey: number) => {
      t = 0
      const e = make([item({ exerciseId: 'run-blues', figure: 1, raise: true, secondsPerKey })], { listen: false }, 60); e.start()
      return trace(e, 270).slice(0, 5)
    }
    expect(bpms(60)).toEqual(['0:1:60', '5:1:70', '10:1:80', '3:1:90', '8:1:100'])
    expect(bpms(30)).toEqual(['0:1:60', '5:1:60', '10:1:70', '3:1:70', '8:1:80'])
    expect(bpms(120)).toEqual(['0:1:60', '0:1:70', '5:1:80', '5:1:90', '10:1:100'])
    expect(keysDone.at(-1)).toBe(10)
  })
  it('autoavaliação: limpa grava; errei segura o BPM e refaz a contagem; dá para corrigir', () => {
    const e = make([item({ exerciseId: 'run-blues', figure: 1, manual: true, raise: true })], { listen: false }, 60); e.start()
    run(e, 2, null)
    expect(e.snapshot().review).toBeNull()
    const next = () => { while (e.snapshot().phase === 'play') run(e, t + 0.05, null); run(e, t + 1, null) }
    run(e, 10, null); next()
    expect(e.snapshot()).toMatchObject({ phase: 'countin', bpm: 70, round: 2, review: { bpm: 60, past: true, rating: null } })
    e.rate('missed')
    expect(e.snapshot()).toMatchObject({ phase: 'countin', bpm: 60, round: 2, review: { bpm: 60, past: true, rating: 'missed' } })
    e.rate('clean')
    expect(e.snapshot()).toMatchObject({ bpm: 70, review: { rating: 'clean' } })
    expect(self).toEqual([])
    run(e, t + 8, null)
    expect(self).toEqual(['run-blues:0:60:1'])
    expect(e.snapshot()).toMatchObject({ phase: 'play', review: { bpm: 70, past: false, rating: null } })
    e.rate('missed'); next()
    expect(e.snapshot()).toMatchObject({ phase: 'countin', bpm: 70, review: { rating: 'missed' } })
    e.pause(); e.rate('clean'); expect(e.snapshot().bpm).toBe(80); e.rate('missed'); e.resume()
    expect(e.snapshot().bpm).toBe(70)
    run(e, t + 8, null)
    expect(self).toHaveLength(1)
    expect(e.snapshot()).toMatchObject({ phase: 'play', bpm: 70, round: 3 })
    e.rate('clean'); e.stop()
    expect(self).toEqual(['run-blues:0:60:1', 'run-blues:0:70:1'])
  })
  it('o metrônomo bate na figura das notas, na contagem só o tempo, e muda junto com ela', () => {
    for (const figure of [1, 2, 4] as const) for (const id of ['run-blues', EX, 'imp-livre-251']) {
      t = 0; clicks = []; subs = []
      const e = make([item({ exerciseId: id, figure, manual: true })], { listen: false }, 60); e.start()
      run(e, 30, null)
      const start = clicks[4].time, first = clicks.length, perBeat = id === EX && figure === 4 ? 3 : figure
      expect(first).toBeGreaterThan(20)
      expect(subs.every((x) => x > start), id).toBe(true)
      const all = [...clicks.slice(4).map((c) => c.time), ...subs].sort((a, b) => a - b)
      all.slice(1).forEach((x, i) => expect(x - all[i]).toBeCloseTo(1 / perBeat, 6))
      expect(clicks.slice(4).every((c, i) => c.accent === (i % 4 === 0))).toBe(true)
    }
    t = 0; clicks = []; subs = []
    const e = make([item({ exerciseId: 'run-blues', figure: 1, manual: true })], { listen: false }, 60); e.start()
    run(e, 6.3, null)
    expect(subs).toEqual([])
    e.setFigure(4); run(e, 10, null)
    expect(subs.length).toBeGreaterThan(8)
    const n = subs.length
    e.setFigure(1); run(e, 14, null)
    expect(subs.length - n).toBeLessThanOrEqual(3)
  })
  it('troca manual: volta curta ainda passa por 1, 2 e 4; sem `raise` o BPM fica', () => {
    const e = make([item({ exerciseId: 'modo-dorico', figure: 0, manual: true, secondsPerKey: 30 })], { listen: false }, 60); e.start()
    const seen: string[] = []
    while (t < 120) { run(e, t + 0.05, null); const s = e.snapshot(); const v = `${s.round}:${s.figure}`; if (s.rep && t - s.rep.start > 0.5 && seen.at(-1) !== v) seen.push(v) }
    expect(seen.slice(0, 5)).toEqual(['1:1', '1:2', '1:4', '2:1', '2:2'])
    expect(e.snapshot().bpm).toBe(60)
  })
  it('troca manual com MIDI: o BPM sobe só com repetições limpas, sem sair do tom', () => {
    const e = make([item({ manual: true, raise: true, secondsPerKey: 30 })]); e.start()
    run(e, 100)
    expect(e.snapshot().bpm).toBeGreaterThan(140)
    expect(e.snapshot().stats).toMatchObject({ wrong: 0, miss: 0 })
    t = 0; best = {}
    const f = make([item({ manual: true, raise: true, secondsPerKey: 30 })]); f.start()
    run(f, 100, null)
    expect(f.snapshot()).toMatchObject({ key: 0, bpm: 120 })
    expect(f.snapshot().round).toBeGreaterThan(2)
  })
  it('troca manual: pausar mantém volta e tempo; na rotina acaba no tempo do item', () => {
    const e = make([item({ exerciseId: 'modo-dorico', figure: 0, manual: true, raise: true, totalSeconds: 150 }), item()], { listen: false }, 70); e.start()
    run(e, 72, null)
    const a = e.snapshot()
    expect(a.round).toBe(2)
    e.pause(); t += 30; e.resume(); run(e, t + 4, null)
    const b = e.snapshot()
    expect(b).toMatchObject({ round: 2, bpm: a.bpm, figure: a.figure, key: 0 })
    expect(Math.abs(b.secondsLeft - a.secondsLeft)).toBeLessThan(1.5)
    expect(Math.abs(b.itemLeft! - a.itemLeft!)).toBeLessThan(1.5)
    run(e, t + 105, null)
    expect(e.snapshot()).toMatchObject({ itemIdx: 1, round: 0 })
    expect(practice['modo-dorico']).toBeCloseTo(150, 0)
  })

  it('rotina: encadeia exercícios, mostra o restante, termina e soma o tempo', () => {
    const e = make([item({ secondsPerKey: 60, totalSeconds: 90 }), item({ exerciseId: 'run-blues', secondsPerKey: 30, totalSeconds: 60 })])
    e.start()
    run(e, 12.18, null)
    expect(e.snapshot().totalLeft!).toBeCloseTo(140, 0)
    run(e, 1000, null)
    const s = e.snapshot()
    expect(s).toMatchObject({ phase: 'done', totalLeft: 0, itemIdx: 1 })
    expect(practice[EX]).toBeCloseTo(90, 1)
    expect(practice['run-blues']).toBeCloseTo(60, 1)
    expect(keysDone).toEqual([5, 5, 10]) // o trecho de 30 s cortado não conta como tonalidade completa
  })

  it('pausar e retomar preserva tempo restante, tonalidade e BPM', () => {
    const e = make([item()]); e.start()
    run(e, 15)
    const bpm = e.snapshot().bpm
    e.pause()
    const left = e.snapshot().secondsLeft
    t += 100
    e.tick(); expect(e.snapshot().secondsLeft).toBeCloseTo(left, 5)
    e.resume()
    run(e, t + 1, null)
    expect(e.snapshot()).toMatchObject({ phase: 'countin', key: 0, bpm })
    expect(e.snapshot().secondsLeft).toBeCloseTo(left, 5)
    expect(practice[EX]).toBeCloseTo(60 - left, 1)
  })

  it('pular na rotina desconta só o tempo tocado', () => {
    const e = make([item({ totalSeconds: 120 })]); e.start()
    run(e, 12.18, null)
    e.skip()
    expect(e.snapshot().key).toBe(5)
    expect(e.snapshot().totalLeft!).toBeCloseTo(110, 0)
  })

  it('improviso: aceita a escala em qualquer oitava e tempo, sem perdidas nem BPM automático', () => {
    const e = make([item({ exerciseId: 'imp-livre-251' })]); e.start()
    run(e, 2.18 + 0.33, null)
    expect(e.noteOn(29, t)).toBe('ok') // F grave sobre Dm7
    expect(e.noteOn(61, t)).toBe('wrong') // C#
    run(e, 40, null)
    const s = e.snapshot()
    expect(s.stats).toMatchObject({ inScale: 1, outScale: 1, ok: 0, wrong: 0, miss: 0, reps: 0, meanMs: null })
    expect(s.bpm).toBe(120)
    e.setBpm(100)
    expect(e.snapshot().bpm).toBe(100)
  })
  it('improviso: o modelo acompanha o acorde, e a troca aceita as notas dos dois', () => {
    const e = make([item({ exerciseId: 'imp-livre-blues' })]); e.start()
    run(e, 2.18 + 2.5, null)
    expect(e.snapshot().targetStep).toBe(1)
    expect(e.noteOn(64, t)).toBe('wrong') // E sobre F7
    run(e, 2.18 + 4 - 0.05, null)
    expect(e.noteOn(64, t)).toBe('ok') // antecipando o C7
  })

  it('progressão: 1, 2 e 4 notas por tempo dentro de cada tom, sem pular etapa', () => {
    for (const id of [EX, 'run-blues', 'shout-turnaround', 'drop2-escala']) for (const listen of [true, false]) {
      t = 0; clicks = []
      const e = make([item({ exerciseId: id, figure: 0 })], { listen }, 90); e.start()
      const seen: string[] = []
      while (t < 75) {
        run(e, t + 0.05, null)
        const s = e.snapshot()
        const v = `${s.key}:${s.figure}`
        if (s.phase === 'play' && seen[seen.length - 1] !== v) seen.push(v)
      }
      expect(seen, id).toEqual(['0:1', '0:2', '0:4', '5:1'])
    }
  })
  it('robô perfeito em cada figura: tudo certo e o BPM sobe', () => {
    for (const figure of [1, 2, 4] as const) for (const id of [EX, 'run-blues', 'ham-baixo']) {
      t = 0
      const e = make([item({ exerciseId: id, figure, secondsPerKey: 300 })], {}, 100); e.start()
      const hit = new Set<string>()
      while (t < 60) {
        t += 0.01; e.tick()
        const s = e.snapshot()
        if (!s.rep) continue
        buildExercise(id, 0, figure).steps.forEach((st, i) => {
          const at = s.rep!.start + (st.beat * (s.rep!.end - s.rep!.start)) / buildExercise(id, 0, figure).beats
          const k = `${s.rep!.start}:${i}`
          if (at <= t && at > t - 0.05 && !hit.has(k)) { hit.add(k); for (const n of st.notes) e.noteOn(n.midi, at) }
        })
      }
      const { stats, bpm } = e.snapshot()
      expect(stats, `${id} ${figure}`).toMatchObject({ wrong: 0, miss: 0, timing: 0 })
      expect(bpm).toBeGreaterThan(100)
    }
  })
  it('trocar a figura tocando vale no próximo tempo, sem mudar o cronômetro nem gerar perdidas do trecho cortado', () => {
    const e = make([item({ exerciseId: 'run-blues', figure: 1 })], {}, 60); e.start()
    run(e, 4.18 + 0.1, null)
    const { stats } = e.snapshot()
    e.setFigure(4)
    run(e, 4.18 + 1.05, null)
    expect(e.snapshot()).toMatchObject({ figure: 4, phase: 'play' })
    expect(e.snapshot().secondsLeft).toBeCloseTo(58.95, 1)
    expect(e.snapshot().stats.miss - stats.miss).toBe(1)
    e.pause(); e.setFigure(0); e.resume(); run(e, t + 4.4, null)
    expect(e.snapshot()).toMatchObject({ figure: 1, phase: 'play' })
  })

  it('só metrônomo: não corrige, o modelo anda com o tempo e o cronômetro funciona', () => {
    const e = make([item({ secondsPerKey: 30 })], { listen: false }); e.start()
    run(e, 2.18 + 0.5, null); expect(e.snapshot()).toMatchObject({ targetStep: 0 })
    run(e, 2.18 + 1.1, null); expect(e.snapshot()).toMatchObject({ targetStep: 1 })
    expect(e.noteOn(100, t)).toBe('free')
    run(e, 33.5, null)
    expect(e.snapshot()).toMatchObject({ key: 5, stats: { wrong: 0, miss: 0 } })
    expect(practice[EX]).toBeCloseTo(30, 1)
    expect(best).toEqual({})
  })

  it('trocar o BPM com o app rodando vale no próximo tempo e não perde o cronômetro', () => {
    const e = make([item()], { listen: false }, 60); e.start()
    run(e, 4.18 + 1.5, null)
    const left = e.snapshot().secondsLeft
    e.setBpm(120)
    expect(e.snapshot().bpm).toBe(120)
    run(e, 12, null)
    const after = clicks.filter((c) => c.time > 6).map((c) => c.time)
    expect(after[0]).toBeCloseTo(6.18, 5)
    expect(clicks.find((c) => Math.abs(c.time - 6.18) < 1e-6)!.accent).toBe(true)
    for (let i = 1; i < after.length; i++) expect(after[i] - after[i - 1]).toBeCloseTo(0.5, 5)
    expect(left - e.snapshot().secondsLeft).toBeCloseTo(t - 5.68, 1)
    t = 0; clicks = []
    const f = make([item()], { listen: false }, 60); f.start(); run(f, 4, null); f.setBpm(120); f.setBpm(100); run(f, 8, null)
    const play = clicks.filter((c) => c.time > 4.1).map((c) => c.time)
    expect(play[0]).toBeCloseTo(4.18, 5); expect(play[2] - play[1]).toBeCloseTo(0.6, 5)
    expect(new Set(play.map((x) => x.toFixed(4))).size).toBe(play.length)
  })

  it('todos os exercícios aceitam execução perfeita em ritmo alto', () => {
    for (const id of ['shout-drive', 'shout-walk', 'shout-turnaround', 'run-65321-duas-maos', 'run-blues', 'pass-tritone']) {
      t = 0
      const e = make([item({ exerciseId: id, key: 11 })], {}, 200); e.start()
      run(e, 30, 0.02)
      const s = e.snapshot()
      expect([id, s.stats.wrong, s.stats.miss, s.stats.timing]).toEqual([id, 0, 0, 0])
      expect(s.bpm).toBeGreaterThan(200)
    }
  })
})
