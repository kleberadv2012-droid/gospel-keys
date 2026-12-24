import { useEffect, useState } from 'react'

/** Campo numérico que só confirma ao sair ou com Enter: digitar "1" a caminho de "120" não vira 30. */
export function NumberField({ value, min, max, onChange, ...rest }: {
  value: number; min: number; max: number; onChange: (n: number) => void; 'aria-label'?: string
}) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = () => {
    const n = Math.round(Number(text))
    const ok = text.trim() !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : value
    setText(String(ok))
    if (ok !== value) onChange(ok)
  }
  return (
    <input
      {...rest} type="number" inputMode="numeric" min={min} max={max} value={text}
      onChange={(e) => setText(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
    />
  )
}
