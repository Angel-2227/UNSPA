import { Megaphone, Users, Palette, MapPin, Sparkles } from 'lucide-react'
import { useContenido } from '../contenido/ContenidoContext'
import Foto from './Foto'
import { E } from '../editor/E'
import Marco from '../editor/Marco'
import { BarraItem, BotonAgregar } from '../editor/Controles'
import { EscenaStickers, Flor } from './Decor'

const ICONOS = [Megaphone, MapPin, Users, Palette, Sparkles]

export default function Nosotros() {
  const { c, editando } = useContenido()
  const t = c.textos.nosotros
  const T = (k) => ['textos', 'nosotros', k]
  return (
    <section className="seccion tarjeta-nosotros" id="nosotros" aria-labelledby="t-nosotros">
      <Marco className="nos-foto" r={['config', 'imagenes', 'nosotros']}>
        <Foto r={['config', 'imagenes', 'nosotros']} src={c.config.imagenes?.nosotros} alt="Equipo y trazos de Kroma">
          <EscenaStickers />
        </Foto>
      </Marco>
      <div className="nos-texto">
        <E as="h2" id="t-nosotros" className="titulo-bloque" r={T('titulo')} />
        <E as="p" className="nos-sub" r={T('subtitulo')} />
        <E as="p" multi className="libre-parrafo" r={T('parrafo')} />
        <E as="p" className="firma" r={T('firma')} />
        <E as="p" className="nos-eslogan" r={T('eslogan')} />
      </div>
      <ul className="nos-lista">
        {t.lista.map((txt, i) => {
          if (!txt && !editando) return null
          const Icono = ICONOS[i % ICONOS.length]
          return <li key={i} data-item><span className="icono-circulo"><Icono size={20} strokeWidth={2.2} /></span><E r={[...T('lista'), i]} /><BarraItem lista={T('lista')} i={i} /></li>
        })}
        <BotonAgregar lista={T('lista')} nuevo={() => 'Nuevo'}>Añadir</BotonAgregar>
      </ul>
      <Flor color="#CA2F79" className="deco nos-flor" />
    </section>
  )
}
