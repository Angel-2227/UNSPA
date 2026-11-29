import { useContenido } from '../contenido/ContenidoContext'
import { seguro } from '../contenido/util'
import { IconoInstagram } from './Decor'
import { E } from '../editor/E'

const ENLACES = { nosotros: 'Nosotros', eventos: 'Eventos', videos: 'Videos', participar: 'Participar', comunidad: 'Comunidad' }

export default function Nav() {
  const { c } = useContenido()
  const visibles = c.secciones.orden.filter((k) => ENLACES[k] && !c.secciones.ocultas.includes(k))
  return (
    <nav className="nav" aria-label="Principal">
      <a href="#inicio" className="nav-logo" aria-label="Kroma, inicio">
        <img src="/logo.png" alt="Kroma" width="100" height="38" />
      </a>
      <ul className="nav-links">
        {visibles.map((k) => (
          <li key={k}><a href={`#${k}`}>{ENLACES[k]}</a></li>
        ))}
      </ul>
      <a className="btn btn-primario btn-chico" href={seguro(c.config.instagramUrl)} target="_blank" rel="noopener noreferrer">
        <IconoInstagram size={16} /> <E r={['textos', 'nav', 'cta']} />
      </a>
    </nav>
  )
}
