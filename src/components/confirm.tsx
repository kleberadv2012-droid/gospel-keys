import { useEffect, useRef, useState } from 'react'

interface Req { text: string; action: string; done: (ok: boolean) => void }
let show: ((r: Req) => void) | null = null

/** Substitui window.confirm, que não funciona com o app dentro de outra página. */
export const ask = (text: string, action: string) => new Promise<boolean>((done) => (show ? show({ text, action, done }) : done(false)))

export function ConfirmHost() {
  const [req, setReq] = useState<Req | null>(null)
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => { show = setReq; return () => { show = null } }, [])
  useEffect(() => { if (req) ref.current?.showModal() }, [req])
  if (!req) return null
  const end = (ok: boolean) => { ref.current?.close(); setReq(null); req.done(ok) }
  return (
    <dialog ref={ref} onCancel={(e) => { e.preventDefault(); end(false) }}>
      <p>{req.text}</p>
      <div className="actions"><button autoFocus onClick={() => end(false)}>Cancelar</button><button className="primary" onClick={() => end(true)}>{req.action}</button></div>
    </dialog>
  )
}
