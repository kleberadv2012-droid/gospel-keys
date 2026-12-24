/** Abre ao lado no computador; no celular, segue como link comum (abre o app do YouTube/Instagram). */
export function VideoLink({ url }: { url: string }) {
  return (
    <a className="button" href={url} target="_blank" rel="noopener noreferrer" onClick={(e) => {
      if (window.self !== window.top || matchMedia('(pointer: coarse)').matches) return
      e.preventDefault()
      const w = 520
      window.open(url, 'gospel-keys-video', `popup,noopener,width=${w},height=${Math.min(860, screen.availHeight)},left=${screen.availWidth - w},top=0`)
    }}>Abrir vídeo</a>
  )
}
