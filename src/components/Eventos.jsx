import { useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { useContenido } from '../contenido/ContenidoContext'
import { seguro, esExterno } from '../contenido/util'
import Foto from './Foto'
import { Flor, Asterisco } from './Decor'
import { E } from '../editor/E'
import Marco from '../editor/Marco'
import { BarraItem, BotonAgregar } from '../editor/Controles'

const tinte = { magenta: '#F29BC0', cian: '#8FD4F2', lima: '#D9E68F' }

function Tarjeta({ e, instagram, lista, i, editando }) {
  const R = (k) => [...lista, i, k]
  const href = e.enlace ? seguro(e.enlace) : e.destacado ? '#participar' : seguro(instagram)
  return (
    <article className={`ev-card${e.destacado ? ' ev-destacado' : ''}`} data-item style={e.bg ? { background: e.bg } : undefined}>
      <BarraItem lista={lista} i={i} forma="evento" />
      <E as="p" className="ev-cat" r={R('categoria')} ph="Categoría" />
      <E as="h3" r={R('titulo')} ph="Título" />
      <E as="p" className="ev-sub" r={R('subtitulo')} ph="Descripción" />
      <Marco className="ev-portada" r={R('imagen')} style={{ background: tinte[e.color] || tinte.magenta }}>
        <Foto r={R('imagen')} src={e.imagen} alt={e.titulo} className="ev-img">
          <Flor color="rgba(255,255,255,.65)" className="ev-flor" />
          <Asterisco color="#0F0F0F" className="ev-asterisco" />
        </Foto>
        {(e.fecha || editando) && <E className="ev-fecha" r={R('fecha')} ph="Fecha" />}
        <a className="ev-flecha" href={href} aria-label={`${e.titulo}: ver más`} {...(esExterno(href) ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
          <ArrowUpRight size={20} />
        </a>
      </Marco>
    </article>
  )
}

export default function Eventos() {
  const { c, editando } = useContenido()
  const t = c.textos.eventos
  const [vista, setVista] = useState('proximos')
  const lista = c.eventos[vista] || []
  return (
    <section className="seccion panel panel-magenta" id="eventos" aria-labelledby="t-eventos">
      <div className="panel-cab">
        <E as="h2" id="t-eventos" className="titulo-bloque claro" r={['textos', 'eventos', 'titulo']} />
        <div className="pildoras" role="tablist" aria-label="Tipo de eventos">
          {[['proximos', 'proximos'], ['realizados', 'realizados']].map(([id, k]) => (
            <button key={id} role="tab" id={`tab-${id}`} aria-selected={vista === id} aria-controls="lista-eventos" onClick={() => setVista(id)}>
              <E r={['textos', 'eventos', k]} />
            </button>
          ))}
        </div>
      </div>
      <div id="lista-eventos" role="tabpanel" aria-labelledby={`tab-${vista}`} className="ev-grid entra" key={vista}>
        {lista.map((e, i) => <Tarjeta key={`${e.id || i}`} e={e} instagram={c.config.instagramUrl} lista={['eventos', vista]} i={i} editando={editando} />)}
        {!lista.length && <p className="ev-vacio">Aún no hay eventos aquí.</p>}
        <BotonAgregar lista={['eventos', vista]} nuevo={() => ({ id: Math.random().toString(36).slice(2, 8), categoria: 'Categoría', titulo: 'Nuevo evento', subtitulo: 'Descripción', fecha: 'Por definir', color: 'magenta', imagen: null, destacado: false, enlace: '' })}>Añadir evento</BotonAgregar>
      </div>
    </section>
  )
}
