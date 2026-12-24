/** Web MIDI: conexão a quente, nome dos aparelhos e eventos de nota. */

export type MidiStatus = 'asking' | 'unsupported' | 'denied' | 'ready'
export interface MidiState { status: MidiStatus; devices: string[] }
export interface MidiHandlers {
  /** `time` na escala de performance.now(). */
  noteOn(midi: number, time: number): void
  noteOff(midi: number): void
}

let state: MidiState = { status: 'asking', devices: [] }
let access: MIDIAccess | null = null
let handlers: MidiHandlers | null = null
const listeners = new Set<() => void>()

function set(s: MidiState) {
  state = s
  listeners.forEach((f) => f())
}
export const getMidiState = () => state
export function subscribeMidi(f: () => void) {
  listeners.add(f)
  return () => void listeners.delete(f)
}

const held = new Map<string, Set<number>>()

export function parseMidi(data: ArrayLike<number>) {
  const cmd = data[0] & 0xf0
  if (cmd === 0x90 && data[2] > 0) return { type: 'on' as const, midi: data[1] }
  if (cmd === 0x80 || cmd === 0x90) return { type: 'off' as const, midi: data[1] }
  return null
}

function onMessage(id: string, e: MIDIMessageEvent) {
  if (!e.data || !handlers) return
  const m = parseMidi(e.data)
  if (!m) return
  if (m.type === 'on') {
    if (!held.has(id)) held.set(id, new Set())
    held.get(id)!.add(m.midi)
    handlers.noteOn(m.midi, e.timeStamp || performance.now())
  } else {
    held.get(id)?.delete(m.midi)
    handlers.noteOff(m.midi)
  }
}

function refresh() {
  if (!access) return
  const devices: string[] = []
  access.inputs.forEach((input) => {
    if (input.state === 'connected') {
      devices.push(input.name || 'Teclado MIDI sem nome')
      input.onmidimessage = (e) => onMessage(input.id, e)
    } else {
      // Cabo puxado com notas presas: solta tudo.
      held.get(input.id)?.forEach((n) => handlers?.noteOff(n))
      held.delete(input.id)
    }
  })
  if (state.status !== 'ready' || devices.join('|') !== state.devices.join('|')) set({ status: 'ready', devices })
}

export async function connectMidi(h: MidiHandlers) {
  handlers = h
  if (!navigator.requestMIDIAccess) return set({ status: 'unsupported', devices: [] })
  if (access) return refresh()
  set({ status: 'asking', devices: [] })
  try {
    access = await navigator.requestMIDIAccess({ sysex: false })
    access.onstatechange = refresh
    refresh()
  } catch {
    set({ status: 'denied', devices: [] })
  }
}
