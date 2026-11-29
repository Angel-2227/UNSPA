import { Send, MapPin, CalendarDays } from 'lucide-react'
import { useContenido } from '../contenido/ContenidoContext'
import { seguro } from '../contenido/util'
import { FlorG, IconoInstagram, Flor, Asterisco } from './Decor'
import { E } from '../editor/E'

export default function Cierre() {
  const { c } = useContenido()
  const t = c.textos.cierre
  const e = c.config.evento
  return (
    <section className="seccion cierre" id="cierre" aria-labelledby="t-cierre">
      <div className="cierre-titulo">
        <h2 id="t-cierre">
          <E r={['textos', 'cierre', 'linea1']} />
          <E r={['textos', 'cierre', 'linea2']} />
          <em className="script"><E r={['textos', 'cierre', 'script']} /></em>
        </h2>
      </div>
      <div className="sol" aria-hidden="true">
        <svg viewBox="0 0 200 200">
          <defs><path id="circ-sol" d="M100,100 m-74,0 a74,74 0 1,1 148,0 a74,74 0 1,1 -148,0" /></defs>
          <circle cx="100" cy="100" r="100" fill="#CA2F79" />
          <g className="sol-giro">
            <text fontSize="15" fontWeight="800" fill="#fff" fontFamily="Montserrat, sans-serif">
              <textPath href="#circ-sol" textLength="458" lengthAdjust="spacing">{`${c.config.eslogan.replace(/\.$/, '')} · ${c.config.eslogan.replace(/\.$/, '')} ·`}</textPath>
            </text>
          </g>
          <g transform="translate(100 100) scale(.78)"><FlorG color="#BDD257" /></g>
          <circle cx="100" cy="100" r="13" fill="#0F0F0F" />
        </svg>
      </div>
      <div className="cierre-tarjeta">
        <E as="h3" r={['textos', 'cierre', 'tarjetaTitulo']} />
        <E as="p" multi r={['textos', 'cierre', 'tarjetaTexto']} />
        <a className="btn btn-primario" href={seguro(c.config.instagramUrl)} target="_blank" rel="noopener noreferrer">
          <IconoInstagram size={18} /> <E r={['textos', 'cierre', 'boton']} />
        </a>
      </div>
      <ul className="cierre-datos">
        <li><IconoInstagram size={18} /> <E r={['config', 'instagramUsuario']} /></li>
        <li><MapPin size={18} /> <E r={['config', 'evento', 'lugar']} /></li>
        <li><CalendarDays size={18} /> {e.fecha === e.hora ? `Fecha y hora: ${String(e.fecha).toLowerCase()}` : `${e.fecha}, ${e.hora}`}</li>
        <li><Send size={18} /> Mensajes por Instagram</li>
      </ul>
      <Flor color="#2AB0E6" className="deco cierre-flor" />
      <Asterisco color="#BDD257" className="deco cierre-asterisco" />
    </section>
  )
}
