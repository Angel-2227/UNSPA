import { MapPin, Brush, Palette, Package, Smile, StickyNote } from 'lucide-react'
import { useContenido } from '../contenido/ContenidoContext'
import { Flor } from './Decor'
import { E } from '../editor/E'
import { BarraItem, BotonAgregar } from '../editor/Controles'

const ICONOS = [MapPin, Brush, Palette, Package, Smile, StickyNote]
const tintes = ['#F8DCE8', '#D6EFFA', '#EAF1C4', '#FBE3C4']

export default function Participar() {
  const { c } = useContenido()
  const t = c.textos.participar
  const e = c.config.evento
  return (
    <section className="seccion participar" id="participar" aria-labelledby="t-participar">
      <div className="part-izq">
        <E as="h2" id="t-participar" className="titulo-bloque" r={['textos', 'participar', 'titulo']} />
        <ul className="part-lista">
          {t.pasos.map((p, i) => {
            const Icono = ICONOS[i % ICONOS.length]
            return (
              <li key={i} data-item>
                <BarraItem lista={['textos', 'participar', 'pasos']} i={i} horizontal={false} />
                <span className="icono-circulo"><Icono size={20} strokeWidth={2.2} /></span>
                <div><E as="strong" r={['textos', 'participar', 'pasos', i, 'titulo']} ph="Título" /><E r={['textos', 'participar', 'pasos', i, 'detalle']} ph="Detalle" /></div>
              </li>
            )
          })}
        </ul>
        <BotonAgregar lista={['textos', 'participar', 'pasos']} nuevo={() => ({ titulo: 'Nuevo paso', detalle: '' })}>Añadir paso</BotonAgregar>
        <dl className="part-datos">
          <div><dt>Fecha</dt><dd><E r={['config', 'evento', 'fecha']} /></dd></div>
          <div><dt>Hora</dt><dd><E r={['config', 'evento', 'hora']} /></dd></div>
          <div><dt>Lugar</dt><dd><E r={['config', 'evento', 'lugar']} />. <E r={['config', 'evento', 'direccion']} />.</dd></div>
          <div><dt>Duración</dt><dd><E r={['config', 'evento', 'duracion']} /></dd></div>
        </dl>
      </div>
      <div className="part-der">
        <E as="h2" className="titulo-bloque rosa" r={['textos', 'participar', 'tituloMetas']} />
        <div className="metas">
          {c.config.metas.map((m, i) => (
            <div className="meta" key={i} data-item style={{ background: tintes[i % tintes.length] }}>
              <BarraItem lista={['config', 'metas']} i={i} />
              <E as="b" r={['config', 'metas', i, 'valor']} ph="0" />
              <E r={['config', 'metas', i, 'etiqueta']} ph="Descripción" />
            </div>
          ))}
          <BotonAgregar lista={['config', 'metas']} nuevo={() => ({ valor: '0', etiqueta: 'Nueva meta' })}>Añadir meta</BotonAgregar>
        </div>
        <Flor color="#BDD257" className="deco part-flor" />
      </div>
    </section>
  )
}
