import { useState, type ReactNode } from 'react'
import { useData, useLive } from '../hooks'
import { dayKey, exportData, importData, updateSettings, type Settings } from '../store'

type NumKey = 'toleranceMs' | 'latencyMs' | 'restSeconds' | 'clickVolume'
type BoolKey = 'startFromBest' | 'correction'

export function SettingsScreen() {
  const { settings: s } = useData()
  const range = (k: NumKey, label: string, min: number, max: number, step: number, show: (n: number) => string, help?: ReactNode) => (
    <div className="setting">
      <label htmlFor={k}>{label}</label>
      <input id={k} type="range" min={min} max={max} step={step} value={s[k]} onChange={(e) => updateSettings({ [k]: Number(e.target.value) } as Partial<Settings>)} />
      <output htmlFor={k}>{show(s[k])}</output>
      {help && <p>{help}</p>}
    </div>
  )
  const check = (k: BoolKey, label: string, help?: string) => (
    <div className="setting">
      <label className="check"><input type="checkbox" checked={s[k]} onChange={(e) => updateSettings({ [k]: e.target.checked } as Partial<Settings>)} />{label}</label>
      {help && <p>{help}</p>}
    </div>
  )
  const pct = (n: number) => `${Math.round(n * 100)}%`
  return (
    <main className="page">
      <div className="title"><div><h1>Ajustes</h1><p>Valem para todos os exercícios e já entram em vigor.</p></div></div>
      <h2>Correção</h2>
      {check('correction', 'Corrigir pelo teclado MIDI quando ele estiver ligado', 'Desligado, ou sem teclado, o app funciona como metrônomo, cronômetro e modelo.')}
      {range('toleranceMs', 'Tolerância', 20, 150, 5, (n) => `±${n} ms`)}
      {range('latencyMs', 'Compensação de latência', -100, 300, 5, (n) => `${n} ms`,
        'O app já desconta a latência que o Chrome informa. Se o desvio médio ficar sempre no mesmo valor positivo mesmo tocando colado no clique, coloque esse valor aqui. Evite fone Bluetooth para treinar.')}
      <h2>Sessão</h2>
      {range('restSeconds', 'Pausa entre tonalidades', 0, 30, 1, (n) => `${n} s`)}
      {check('startFromBest', 'Partir do melhor BPM de cada tonalidade', 'Desligado, toda tonalidade parte do BPM inicial do exercício.')}
      <h2>Som</h2>
      {range('clickVolume', 'Volume do metrônomo', 0, 1, 0.05, pct, 'É o único som do app: ele não toca nenhuma nota. Em 0%, o metrônomo fica só na tela, e também some o aviso dos 5 segundos finais.')}
      <h2>Backup</h2>
      <Backup />
      <p className="hint">Versão de {new Date(__BUILD__).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p>
    </main>
  )
}

function Backup() {
  const { snapshot } = useLive()
  const busy = !!snapshot && snapshot.phase !== 'done'
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const save = () => {
    const url = URL.createObjectURL(new Blob([exportData()], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `gospel-keys-${dayKey()}.json`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    setMsg({ ok: true, text: 'Backup baixado. Guarde o arquivo no iCloud ou no Google Drive.' })
  }
  const load = async (f: File | undefined) => {
    if (!f) return
    try {
      importData(await f.text())
      setMsg({ ok: true, text: 'Backup importado.' })
    } catch {
      setMsg({ ok: false, text: 'Este arquivo não é um backup do Gospel Keys. Nada foi alterado.' })
    }
  }
  return (
    <div className="backup">
      <p className="hint">Leva seus exercícios, BPMs e tempo praticado para outro computador ou endereço. Ao importar, vale o maior BPM e o maior tempo; ajustes e rotina passam a ser os do arquivo.</p>
      <div className="actions">
        {/* Dentro de outra página o navegador bloqueia downloads. */}
        {window.self === window.top && <button onClick={save}>Exportar backup</button>}
        <label className={`file ${busy ? 'off' : ''}`}>Importar backup
          <input type="file" accept=".json,application/json" disabled={busy} onChange={(e) => { void load(e.target.files?.[0]); e.target.value = '' }} />
        </label>
      </div>
      {msg && <p role="status" className={msg.ok ? '' : 'error'}>{msg.text}</p>}
    </div>
  )
}
