import { useEffect, useMemo, useRef, useState } from 'react'
import { onNote } from '../controller'
import type { Verdict } from '../engine/session'
import { useData, useLive } from '../hooks'
import { addNote, isRest, nameIn, parseVideoUrl, STEP_BEATS, type CustomExercise, type CustomStep } from '../music/custom'
import { MODULES, OWN_THEME, type ExNote } from '../music/exercises'
import { CIRCLE_OF_FOURTHS, keyLabel, tonicName, type Mode } from '../music/theory'
import { deleteCustom, getData, saveCustom } from '../store'
import { Keyboard } from './Keyboard'
import { ask } from './confirm'
import { VideoLink } from './VideoLink'
import { NumberField } from './NumberField'

const blank = (): CustomExercise => ({
  id: `meu-${crypto.randomUUID()}`, title: '', url: '', theme: '', mode: 'major', tonic: 0, bpm: 70, split: 60, steps: [],
})
const BEAT_LABEL: Record<number, string> = { 0.5: '½ tempo', 1: '1 tempo', 1.5: '1½ tempo', 2: '2 tempos', 3: '3 tempos', 4: '4 tempos' }

export function CustomScreen({ onPractice }: { onPractice: (id: string) => void }) {
  const data = useData()
  const { snapshot } = useLive()
  const [draft, setDraft] = useState<CustomExercise | null>(null)
  if (snapshot && snapshot.phase !== 'done') {
    return <main className="page"><h1>Meus exercícios</h1><p className="hint">Há uma sessão em andamento. Encerre em Praticar para criar ou editar exercícios.</p></main>
  }
  if (draft) return <Editor key={draft.id} initial={draft} onClose={() => setDraft(null)} onPractice={onPractice} />
  return (
    <main className="page">
      <div className="title">
        <div>
          <h1>Meus exercícios</h1>
          <p>Guarde o link de uma aula e grave a frase tocando no seu teclado.</p>
        </div>
      </div>
      <NewLink onCreate={(url) => setDraft({ ...blank(), url })} />
      {!data.custom.length && <p className="hint">Nenhum exercício seu ainda. O app não ouve o vídeo: é você quem toca as notas, e ele transpõe para as 12 tonalidades.</p>}
      {!!data.custom.length && (
        <ul className="routine mine">
          {data.custom.map((c) => (
            <li key={c.id}>
              <strong>{c.title}</strong>
              <span className="note">{c.theme && `${c.theme}. `}{c.steps.length ? `${c.steps.filter((s) => !isRest(s)).length} passos, gravado em ${keyLabel(c.tonic, c.mode)}` : 'Só o link. Faltam as notas.'}</span>
              <span className="row-actions">
                {c.url && <VideoLink url={c.url} />}
                <button onClick={() => setDraft(c)}>{c.steps.length ? 'Editar' : 'Gravar notas'}</button>
                {c.steps.length > 0 && <button onClick={() => onPractice(c.id)}>Praticar</button>}
                <button onClick={async () => { if (await ask(`Apagar "${c.title}" e os melhores BPMs dele? Não dá para desfazer.`, 'Apagar')) deleteCustom(c.id) }}>Apagar</button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

function NewLink({ onCreate }: { onCreate: (url: string) => void }) {
  const [text, setText] = useState('')
  const [bad, setBad] = useState(false)
  return (
    <form className="new-link" onSubmit={(e) => {
      e.preventDefault()
      const url = parseVideoUrl(text)
      if (url) onCreate(url)
      else setBad(true)
    }}>
      <label htmlFor="link">Link do YouTube ou Instagram</label>
      <input id="link" type="text" inputMode="url" placeholder="https://www.youtube.com/watch?v=…" value={text} aria-invalid={bad} onChange={(e) => { setText(e.target.value); setBad(false) }} />
      <button className="primary">Criar exercício</button>
      <button type="button" onClick={() => onCreate('')}>Criar sem link</button>
      {bad && <p className="error" role="alert">Cole um link do youtube.com, youtu.be ou instagram.com.</p>}
    </form>
  )
}

function Editor({ initial, onClose, onPractice }: { initial: CustomExercise; onClose: () => void; onPractice: (id: string) => void }) {
  const { free } = useLive()
  const [c, setC] = useState(initial)
  const [link, setLink] = useState(initial.url)
  const [rec, setRec] = useState(false)
  const [beats, setBeats] = useState(1)
  const [sel, setSel] = useState<number | null>(null)
  const [error, setError] = useState('')
  const lastTime = useRef<number | null>(null)
  const beatsRef = useRef(beats)
  beatsRef.current = beats
  const patch = (p: Partial<CustomExercise>) => setC((x) => ({ ...x, ...p }))
  const setSteps = (f: (s: CustomStep[]) => CustomStep[]) => {
    lastTime.current = null
    setSel(null)
    setC((x) => {
      const steps = f(x.steps)
      while (steps.length && isRest(steps[0])) steps.shift()
      return { ...x, steps }
    })
  }

  useEffect(() => {
    if (!rec) return
    lastTime.current = null
    return onNote((midi, time) => {
      const prev = lastTime.current
      lastTime.current = time
      setSel(null)
      setC((x) => ({ ...x, steps: addNote(x.steps, midi, time, prev, beatsRef.current) }))
    })
  }, [rec])

  const key = tonicName(c.tonic, c.mode)
  const shown = sel ?? c.steps.length - 1
  const expected = useMemo((): ExNote[] => (c.steps[shown]?.midis ?? []).map((midi) => ({ midi, name: nameIn(key, midi), hand: midi < c.split ? 'L' : 'R' })), [c.steps, shown, key, c.split])
  const pressed = useMemo(() => new Map([...free].map((m): [number, Verdict] => [m, 'free'])), [free])
  const fit = useMemo(() => c.steps.flatMap((s) => s.midis), [c.steps])
  const total = c.steps.reduce((s, x) => s + x.beats, 0)
  const dirty = JSON.stringify(c) !== JSON.stringify(initial) || link !== initial.url

  const save = () => {
    const url = link.trim() ? parseVideoUrl(link) : ''
    if (url === null) { setError('O link precisa ser do YouTube ou do Instagram.'); return false }
    if (!c.title.trim()) { setError('Dê um nome ao exercício.'); return false }
    if (!url && !c.steps.length) { setError('Grave ao menos uma nota ou informe um link.'); return false }
    saveCustom({ ...c, title: c.title.trim(), theme: c.theme.trim(), url })
    return true
  }
  const url = parseVideoUrl(link)

  return (
    <main className="page editor">
      <div className="title">
        <h1>{initial.title || 'Novo exercício'}</h1>
        <div className="actions">
          <button onClick={async () => { if (!dirty || await ask('Sair sem salvar as mudanças?', 'Sair sem salvar')) onClose() }}>Cancelar</button>
          <button onClick={() => { if (save()) onClose() }}>Salvar</button>
          <button className="primary" disabled={!c.steps.length} onClick={() => { if (save()) onPractice(c.id) }}>Salvar e praticar</button>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="fields">
        <label className="wide">Nome
          <input type="text" value={c.title} placeholder="Ex.: Run de passagem do vídeo" onChange={(e) => { patch({ title: e.target.value }); setError('') }} />
        </label>
        <label className="wide">Tema
          <input type="text" list="temas" maxLength={40} value={c.theme} placeholder="Escolha um tema ou escreva um novo" onChange={(e) => patch({ theme: e.target.value })} />
          <datalist id="temas">{[...new Set([...Object.values(MODULES), OWN_THEME, ...getData().custom.map((x) => x.theme).filter(Boolean)])].map((t) => <option key={t} value={t} />)}</datalist>
        </label>
        <label className="wide">Link do vídeo
          <span className="with-button">
            <input type="text" inputMode="url" value={link} onChange={(e) => { setLink(e.target.value); setError('') }} />
            {url && <VideoLink url={url} />}
          </span>
        </label>
        <label>Tonalidade do vídeo
          <select value={c.tonic} onChange={(e) => patch({ tonic: Number(e.target.value) })}>
            {CIRCLE_OF_FOURTHS.map((k) => <option key={k} value={k}>{tonicName(k, c.mode)}</option>)}
          </select>
        </label>
        <label>Modo
          <select value={c.mode} onChange={(e) => patch({ mode: e.target.value as Mode })}><option value="major">Maior</option><option value="minor">Menor</option></select>
        </label>
        <label>BPM inicial<NumberField value={c.bpm} min={30} max={240} onChange={(bpm) => patch({ bpm })} /></label>
        <label>Mão esquerda
          <select value={c.split} onChange={(e) => patch({ split: Number(e.target.value) })}>
            <option value={48}>Abaixo de C3</option><option value={55}>Abaixo de G3</option><option value={60}>Abaixo de C4</option><option value={67}>Abaixo de G4</option>
            <option value={0}>Nada (só direita)</option><option value={128}>Tudo (só esquerda)</option>
          </select>
        </label>
      </div>

      <div className="rec">
        <button className={rec ? 'recording' : 'primary'} aria-pressed={rec} onClick={() => setRec(!rec)}>{rec ? 'Parar gravação' : 'Gravar notas'}</button>
        <label className="inline">Cada passo dura{' '}
          <select value={beats} onChange={(e) => setBeats(Number(e.target.value))}>{STEP_BEATS.map((b) => <option key={b} value={b}>{BEAT_LABEL[b]}</option>)}</select>
        </label>
        <button disabled={!c.steps.length} onClick={() => setSteps((s) => [...s, { midis: [], beats, label: '' }])}>Inserir pausa</button>
        <button disabled={!c.steps.length} onClick={() => setSteps((s) => s.slice(0, -1))}>Desfazer último</button>
        <button disabled={!c.steps.length} onClick={async () => { if (await ask('Apagar todos os passos?', 'Apagar')) setSteps(() => []) }}>Limpar</button>
      </div>
      <p className="hint">{rec
        ? 'Gravando. Toque um acorde ou nota por vez, sem pressa: o ritmo vem da duração escolhida, não da sua velocidade.'
        : 'Treine a frase com o vídeo e só então clique em Gravar notas. Notas tocadas juntas viram um acorde.'}</p>
      <Keyboard expected={expected} pressed={pressed} fit={fit} />

      {c.steps.length > 0 && <>
        <h2>Passos ({total} tempo{total === 1 ? '' : 's'})</h2>
        <ol className="routine steps">
          {c.steps.map((s, i) => {
            const edit = (p: Partial<CustomStep>) => setC((x) => ({ ...x, steps: x.steps.map((y, j) => (j === i ? { ...y, ...p } : y)) }))
            return (
              <li key={i} className={i === shown ? 'on' : ''}>
                <button className="pick" onClick={() => setSel(i)}>{i + 1}. {isRest(s) ? 'Pausa' : s.midis.map((m) => nameIn(key, m)).join(' ')}</button>
                <select aria-label={`Duração do passo ${i + 1}`} value={s.beats} onChange={(e) => edit({ beats: Number(e.target.value) })}>{STEP_BEATS.map((b) => <option key={b} value={b}>{BEAT_LABEL[b]}</option>)}</select>
                {isRest(s) ? <span /> : <input type="text" aria-label={`Cifra do passo ${i + 1}`} placeholder="Cifra (opcional), ex.: Dm7(9)" value={s.label} onChange={(e) => edit({ label: e.target.value })} />}
                <span className="row-actions">
                  <button disabled={i === 0 || isRest(s) || isRest(c.steps[i - 1])} onClick={() => setSteps((a) => [
                    ...a.slice(0, i - 1),
                    { ...a[i - 1], midis: [...new Set([...a[i - 1].midis, ...a[i].midis])].sort((x, y) => x - y) },
                    ...a.slice(i + 1),
                  ])}>Juntar ao anterior</button>
                  <button onClick={() => setSteps((a) => a.filter((_, j) => j !== i))}>Remover</button>
                </span>
              </li>
            )
          })}
        </ol>
      </>}
    </main>
  )
}
