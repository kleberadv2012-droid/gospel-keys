import * as Tone from 'tone'

/**
 * Metrônomo (Tone.js) e conversão entre o relógio do navegador e o do áudio.
 *
 * O app não toca nenhuma nota: o único som é o clique e o aviso do cronômetro.
 * O contexto nativo é criado aqui e entregue ao Tone porque precisamos de
 * getOutputTimestamp(): ele diz qual instante do áudio está saindo do
 * alto-falante em cada performance.now(). É isso que permite comparar o
 * horário do evento MIDI com o clique que o músico realmente ouviu.
 */

let ctx: AudioContext | null = null
let clickGain: Tone.Gain
let buffers: { hi: AudioBuffer; lo: AudioBuffer; sub: AudioBuffer; warn: AudioBuffer }
let latencyMs = 0
let clickVolume = 0.7
const scheduled = new Set<Tone.ToneBufferSource>()
const tickers = new Set<() => void>()

function blip(freq: number, seconds: number, decay: number, partial = 0) {
  const c = ctx!
  const buf = c.createBuffer(1, Math.ceil(seconds * c.sampleRate), c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) {
    const t = i / c.sampleRate
    const env = Math.min(1, t / 0.001) * Math.exp(-t * decay)
    d[i] = env * (Math.sin(2 * Math.PI * freq * t) + partial * Math.sin(2 * Math.PI * freq * 2.76 * t)) * 0.7
  }
  return buf
}

/** Cria o áudio. Precisa ser chamado a partir de um clique ou tecla (regra do Chrome). */
export async function startAudio() {
  if (!ctx) {
    // iPhone: sem isto, a chave de silencioso cala o metrônomo.
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
    if (session) session.type = 'playback'
    ctx = new AudioContext({ latencyHint: 'interactive' })
    Tone.setContext(new Tone.Context(ctx))
    const tc = Tone.getContext() as Tone.Context
    tc.lookAhead = 0
    tc.updateInterval = 0.025
    // O relógio do Tone roda num Worker: não desacelera com a aba em segundo plano.
    tc.on('tick', () => tickers.forEach((f) => f()))

    // Sem limiter/compressor na saída: ele atrasa o som ~6 ms e falsearia a correção.
    clickGain = new Tone.Gain(clickVolume).toDestination()
    buffers = { hi: blip(1760, 0.08, 70, 0.4), lo: blip(1175, 0.07, 80, 0.3), sub: blip(880, 0.035, 130, 0.3), warn: blip(2637, 0.3, 14) }
  }
  await ctx.resume()
}

/** Fora da sessão o app não ocupa a saída de som do Mac. */
export const stopAudio = () => { void ctx?.suspend().catch(() => {}) }

export const audioReady = () => !!ctx
export const now = () => ctx!.currentTime

/** Posição do áudio que soava no instante `perf` (escala de performance.now()). */
export function heardAt(perf: number) {
  const c = ctx!
  const ts = c.getOutputTimestamp?.()
  let t: number
  const est = c.currentTime - (c.outputLatency || c.baseLatency || 0) + (perf - performance.now()) / 1000
  if (ts && ts.contextTime && ts.performanceTime) {
    t = ts.contextTime + (perf - ts.performanceTime) / 1000
    // Alguns dispositivos devolvem carimbos absurdos ao trocar de saída.
    if (Math.abs(t - est) > 0.5) t = est
  } else t = est
  return t
}
/** Igual a heardAt, descontada a compensação manual (usar só para notas tocadas). */
export const playedAt = (perf: number) => heardAt(perf) - latencyMs / 1000
export const heard = () => heardAt(performance.now())

export function onTick(f: () => void) {
  tickers.add(f)
  return () => void tickers.delete(f)
}

export function configureAudio(o: { click: number; latencyMs: number }) {
  clickVolume = o.click
  latencyMs = o.latencyMs
  if (ctx) clickGain.gain.rampTo(o.click, 0.03)
}

function playBuffer(buf: AudioBuffer, time: number, gain: number) {
  const src = new Tone.ToneBufferSource(new Tone.ToneAudioBuffer(buf)).connect(clickGain)
  scheduled.add(src)
  src.onended = () => { scheduled.delete(src); src.dispose() }
  src.start(time, 0, undefined, gain)
}

export const sessionOut = {
  click: (time: number, accent: boolean, sub: boolean) =>
    sub ? playBuffer(buffers.sub, time, 0.45) : playBuffer(accent ? buffers.hi : buffers.lo, time, accent ? 1 : 0.65),
  warn: (time: number) => playBuffer(buffers.warn, time, 0.5),
  cancel() {
    for (const s of scheduled) { try { s.stop(now()) } catch { /* ainda não iniciou */ } }
  },
}
