import { useState } from 'react'
import { esVideo, medioSeguro } from '../contenido/util'
import { BotonMedio } from '../editor/Controles'

// Muestra imagen, video (loop, sin sonido), YouTube («youtube:ID») o Google Drive
// («drive-img:ID» / «drive-video:ID»). Si no existe o falla, muestra el dibujo (children).
function FotoBase({ src, alt = '', className, children }) {
  const [intento, setIntento] = useState(0)
  const [fallo, setFallo] = useState(false)
  const url = medioSeguro(src)
  if (!url || fallo) return children ?? null

  const marco = { border: 0, width: '100%', height: '100%', aspectRatio: '16 / 9' }
  if (url.startsWith('youtube:')) {
    return <iframe className={className} src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(url.slice(8))}`} title={alt || 'Video'} allow="encrypted-media; picture-in-picture" allowFullScreen loading="lazy" style={marco} />
  }
  if (url.startsWith('drive-video:')) {
    return <iframe className={className} src={`https://drive.google.com/file/d/${url.slice(12)}/preview`} title={alt || 'Video'} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen loading="lazy" style={marco} />
  }
  if (url.startsWith('drive-img:')) {
    const id = url.slice(10)
    const fuentes = [`https://drive.google.com/thumbnail?id=${id}&sz=w1600`, `https://lh3.googleusercontent.com/d/${id}=w1600`]
    return (
      <img
        src={fuentes[intento]}
        alt={alt}
        className={className}
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => (intento < fuentes.length - 1 ? setIntento(intento + 1) : setFallo(true))}
      />
    )
  }
  if (esVideo(url)) {
    return <video src={url} className={className} autoPlay muted loop playsInline preload="metadata" onError={() => setFallo(true)} aria-label={alt} />
  }
  return <img src={url} alt={alt} className={className} onError={() => setFallo(true)} loading="lazy" />
}

// `r` (ruta del dato) activa el botón «Cambiar» en el modo editor.
export default function Foto({ r, aceptar, ...props }) {
  if (!r) return <FotoBase {...props} />
  return (
    <>
      <FotoBase {...props} />
      <BotonMedio r={r} aceptar={aceptar} />
    </>
  )
}
