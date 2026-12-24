import { Brand } from '#theme'
import { useState } from 'react'
import { initMidi } from './controller'
import { useLive, useMidi, useNarrow } from './hooks'
import { CustomScreen } from './components/CustomScreen'
import { HistoryScreen } from './components/HistoryScreen'
import { PracticeScreen } from './components/PracticeScreen'
import { RoutineScreen } from './components/RoutineScreen'
import { SettingsScreen } from './components/SettingsScreen'
import { exerciseById } from './music/exercises'
import { ConfirmHost } from './components/confirm'
import { hasSaveError } from './store'
import { useData } from './hooks'

const TABS = [['practice', 'Praticar'], ['custom', 'Meus exercícios'], ['routine', 'Rotina'], ['history', 'Histórico'], ['settings', 'Ajustes']] as const
type Tab = (typeof TABS)[number][0]

function MidiBadge() {
  const { status, devices } = useMidi()
  const phone = useNarrow()
  const [cls, text] =
    phone && !devices.length ? ['off', 'Modo metrônomo']
    : status === 'unsupported' ? ['bad', 'Este navegador não tem Web MIDI. Abra no Chrome.']
    : status === 'denied' ? ['bad', 'MIDI bloqueado. Libere no cadeado da barra de endereço.']
    : status === 'asking' ? ['wait', 'Aguardando você permitir o MIDI…']
    : devices.length ? ['good', devices.join(' + ')]
    : ['wait', 'Nenhum teclado MIDI. Ligue o cabo USB.']
  return (
    <div className={`midi ${cls}`} role="status">
      <i aria-hidden="true" />
      <span>{text}</span>
      {status === 'denied' && !phone && <button className="link" onClick={() => void initMidi()}>Tentar de novo</button>}
    </div>
  )
}

export function App() {
  const [tab, setTab] = useState<Tab>('practice')
  const [selected, setSelected] = useState('251-rootless-a')
  const live = useLive()
  useData() // re-renderiza se a gravação falhar
  const current = exerciseById(selected) ? selected : '251-rootless-a'
  const running = !!live.snapshot && live.snapshot.phase !== 'done'
  return (
    <div className="app">
      <ConfirmHost />
      <header className="top">
        <Brand />
        <nav>
          {TABS.map(([id, label]) => (
            <button key={id} aria-current={tab === id ? 'page' : undefined} onClick={() => setTab(id)}>
              {label}{id === 'practice' && running && tab !== id ? <i className="dot" title="Sessão em andamento" /> : null}
            </button>
          ))}
        </nav>
        <MidiBadge />
      </header>
      {live.error && <p className="alert" role="alert">{live.error}</p>}
      {hasSaveError() && <p className="alert" role="alert">O navegador recusou a gravação dos dados. O histórico desta sessão não está sendo salvo (janela anônima ou disco cheio?).</p>}
      {tab === 'practice' && <PracticeScreen selected={current} onSelect={setSelected} />}
      {tab === 'custom' && <CustomScreen onPractice={(id) => { setSelected(id); setTab('practice') }} />}
      {tab === 'routine' && <RoutineScreen onStarted={() => setTab('practice')} />}
      {tab === 'history' && <HistoryScreen />}
      {tab === 'settings' && <SettingsScreen />}
    </div>
  )
}
