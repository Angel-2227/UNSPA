import Foto from './Foto'
import { seguro, esExterno } from '../contenido/util'
import { useContenido } from '../contenido/ContenidoContext'
import { E } from '../editor/E'
import Marco from '../editor/Marco'

// Sección libre creada desde el panel: título, texto, imagen/video y un botón.
export default function Libre({ s, idx }) {
  const { editando } = useContenido()
  const href = seguro(s.botonUrl)
  const R = (k) => ['extras', idx, k]
  return (
    <section className={`seccion panel libre libre-${s.fondo || 'papel'}`} id={`libre-${s.id}`} aria-label={s.titulo}>
      <div className="libre-texto">
        {(s.titulo || editando) && <E as="h2" className="titulo-bloque" r={R('titulo')} ph="Título" />}
        {(s.texto || editando) && <E as="p" multi className="libre-parrafo" r={R('texto')} ph="Texto" />}
        {editando && <E className="btn btn-primario" r={R('botonTexto')} ph="Texto del botón (opcional)" />}
        {s.botonTexto && href !== '#' && !editando && (
          <a className="btn btn-primario" href={href} {...(esExterno(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
            {s.botonTexto}
          </a>
        )}
      </div>
      {(s.media || editando) && (
        <Marco className="libre-media" r={R('media')}>
          <Foto r={R('media')} src={s.media} alt={s.titulo} />
        </Marco>
      )}
    </section>
  )
}
