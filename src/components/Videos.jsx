import { Play } from 'lucide-react'
import { useContenido } from '../contenido/ContenidoContext'
import { esVideo, medioSeguro, idYoutube, idDrive } from '../contenido/util'
import { E } from '../editor/E'
import Marco from '../editor/Marco'
import { BarraItem, BotonAgregar } from '../editor/Controles'

const fondos = { magenta: '#F29BC0', cian: '#8FD4F2', lima: '#D9E68F' }

function Reproductor({ v }) {
  const src = medioSeguro(v.src)
  const poster = medioSeguro(v.poster) || undefined
  const id = v.tipo === 'youtube' ? idYoutube(v.src) : null
  const idD = v.tipo === 'drive' ? idDrive(v.src) : null
  if (idD) {
    return <iframe src={`https://drive.google.com/file/d/${idD}/preview`} title={v.titulo} allow="autoplay; encrypted-media; picture-in-picture" allowFullScreen loading="lazy" />
  }
  if (id) {
    return (
      <iframe
        src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}${v.sonido === false ? '?mute=1' : ''}`}
        title={v.titulo}
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"
        allowFullScreen
        loading="lazy"
      />
    )
  }
  const sonido = v.sonido !== false
  if (src && (v.tipo === 'mp4' || esVideo(src))) {
    return <video src={src} poster={poster} controls playsInline preload="metadata" muted={!sonido} className={sonido ? undefined : 'sin-sonido'} onVolumeChange={(e) => { if (!sonido && !e.currentTarget.muted) e.currentTarget.muted = true }} />
  }
  return (
    <div className="vid-vacio">
      <span className="vid-play"><Play size={30} fill="currentColor" /></span>
      <span className="vid-pronto">Video pronto</span>
    </div>
  )
}

export default function Videos() {
  const { c } = useContenido()
  return (
    <section className="seccion" id="videos" aria-labelledby="t-videos">
      <E as="h2" id="t-videos" className="titulo-bloque" r={['textos', 'videos', 'titulo']} />
      <div className="vid-fila">
        {c.videos.map((v, i) => (
          <figure className="vid-card" key={`${v.id || i}`} data-item>
            <BarraItem lista={['videos']} i={i} forma="video" />
            <Marco className="vid-marco" r={['videos', i, 'src']} style={{ background: fondos[v.color] || fondos.magenta }}>
              <Reproductor v={v} />
            </Marco>
            <figcaption>
              <E as="strong" r={['videos', i, 'titulo']} ph="Título" />
              <E r={['videos', i, 'detalle']} ph="Descripción" />
            </figcaption>
          </figure>
        ))}
        <BotonAgregar lista={['videos']} nuevo={() => ({ id: Math.random().toString(36).slice(2, 8), titulo: 'Nuevo video', detalle: '', tipo: 'drive', src: null, poster: null, color: 'magenta' })}>Añadir video</BotonAgregar>
      </div>
    </section>
  )
}
