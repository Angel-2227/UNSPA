import { Fragment, lazy, Suspense, useEffect } from 'react'
import { seguro } from './contenido/util'
import InstagramPopup from './components/InstagramPopup'
import { ContenidoProvider, useContenido } from './contenido/ContenidoContext'
import { NOMBRES_SECCION } from './contenido/defaults'
import { BarraSeccion } from './editor/Controles'
import Nav from './components/Nav'
import Hero from './components/Hero'
import Nosotros from './components/Nosotros'
import Eventos from './components/Eventos'
import Videos from './components/Videos'
import Participar from './components/Participar'
import Productos from './components/Productos'
import Comunidad from './components/Comunidad'
import Cierre from './components/Cierre'
import Libre from './components/Libre'
import Pie from './components/Pie'

const Admin = lazy(() => import('./admin/Admin'))
const SECCIONES = { hero: Hero, nosotros: Nosotros, eventos: Eventos, videos: Videos, participar: Participar, productos: Productos, comunidad: Comunidad, cierre: Cierre }
// Secciones con ajustes que no son texto directo (se abren en el inspector).
const AJUSTES = {
  participar: { tipo: 'seccion', forma: 'datos' },
  cierre: { tipo: 'seccion', forma: 'datos' },
  comunidad: { tipo: 'seccion', forma: 'comentarios' },
}

function Pagina() {
  const { c, adminMontado, editando, abrirIG } = useContenido()
  // Los botones de Instagram abren la ventana de la página (salvo que se desactive).
  useEffect(() => {
    if (editando || c.instagram?.popup === false) return undefined
    const f = (e) => {
      const a = e.target.closest?.('a[href]')
      if (!a || a.closest('.ig-tel')) return
      const u = seguro(c.config.instagramUrl)
      if (u !== '#' && (a.getAttribute('href') === u || a.href === u)) { e.preventDefault(); abrirIG('perfil') }
    }
    document.addEventListener('click', f)
    return () => document.removeEventListener('click', f)
  }, [editando, c.instagram?.popup, c.config.instagramUrl])
  const { orden, ocultas } = c.secciones
  // En el editor se ven también las ocultas (atenuadas) para poder volver a mostrarlas.
  const lista = editando ? orden : orden.filter((k) => !ocultas.includes(k))
  return (
    <>
      <a className="salto" href="#contenido">Saltar al contenido</a>
      <Nav />
      <main id="contenido">
        {lista.map((k) => {
          let cuerpo = null
          let nombre = NOMBRES_SECCION[k] || k
          let extraId = null
          let ajustes = AJUSTES[k]
          if (k.startsWith('extra:')) {
            const idx = c.extras.findIndex((x) => `extra:${x.id}` === k)
            if (idx < 0) return null
            const ex = c.extras[idx]
            cuerpo = <Libre s={ex} idx={idx} />
            nombre = `Sección libre: ${ex.titulo || '(sin título)'}`
            extraId = ex.id
            ajustes = { tipo: 'item', r: ['extras', idx], forma: 'extra' }
          } else {
            const S = SECCIONES[k]
            if (!S) return null
            cuerpo = <S />
          }
          const est = c.secciones.estilos?.[k] || {}
          const vars = { ...(est.bg ? { '--sec-bg': est.bg } : {}), ...(est.card ? { '--sec-card': est.card } : {}) }
          const cls = `${est.bg ? ' tiene-bg' : ''}${est.card ? ' tiene-card' : ''}`
          if (!editando) return cls ? <div key={k} className={cls.trim()} style={vars}>{cuerpo}</div> : <Fragment key={k}>{cuerpo}</Fragment>
          return (
            <div key={k} className={`sec-envoltorio ed-seccion${ocultas.includes(k) ? ' ed-oculta' : ''}${cls}`} style={vars}>
              <BarraSeccion k={k} nombre={nombre} i={orden.indexOf(k)} total={orden.length} extraId={extraId} ajustes={ajustes} />
              {cuerpo}
            </div>
          )
        })}
      </main>
      <Pie />
      <InstagramPopup />
      {adminMontado && (
        <Suspense fallback={null}>
          <Admin />
        </Suspense>
      )}
    </>
  )
}

export default function App() {
  return (
    <ContenidoProvider>
      <Pagina />
    </ContenidoProvider>
  )
}
