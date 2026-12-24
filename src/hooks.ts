import { useSyncExternalStore } from 'react'
import { getLive, subscribeLive } from './controller'
import { getMidiState, subscribeMidi } from './midi/midi'
import { getData, subscribeStore } from './store'

export const useData = () => useSyncExternalStore(subscribeStore, getData)
export const useLive = () => useSyncExternalStore(subscribeLive, getLive)
export const useMidi = () => useSyncExternalStore(subscribeMidi, getMidiState)

export function clock(seconds: number, up = true) {
  const s = Math.max(0, up ? Math.ceil(seconds - 0.02) : Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`
}
export const secondsLabel = (s: number) => (s < 60 ? `${s} s` : `${s / 60} min`)

const narrowQuery = window.matchMedia('(max-width: 760px)')
export const useNarrow = () => useSyncExternalStore(
  (f) => { narrowQuery.addEventListener('change', f); return () => narrowQuery.removeEventListener('change', f) },
  () => narrowQuery.matches,
)
