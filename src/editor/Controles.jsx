import { ArrowUp, ArrowDown, ArrowLeft, ArrowRight, Copy, Trash2, SlidersHorizontal, Palette, Plus, Eye, EyeOff, ImagePlus } from 'lucide-react'
import { useContenido } from '../contenido/ContenidoContext'
import { getIn } from '../contenido/util'

const uid = () => Math.random().toString(36).slice(2, 8)

// Barra flotante de un elemento de lista (evento, producto, video, paso, meta…).
// Solo existe en modo editor. `forma` abre el inspector con sus opciones.
export function BarraItem({ lista, i, forma, horizontal = true }) {
  const { c, up, editando, setSel } = useContenido()
  if (!editando) return null
  const items = getIn(c, lista) || []
  const mover = (d) => {
    const j = i + d
    if (j < 0 || j >= items.length) return
    const n = [...items]
    ;[n[i], n[j]] = [n[j], n[i]]
    up(lista, n)
  }
  const duplicar = () => {
    const x = items[i]
    const copia = x && typeof x === 'object' ? { ...x, id: uid() } : x
    up(lista, [...items.slice(0, i + 1), copia, ...items.slice(i + 1)])
  }
  const borrar = () => { if (window.confirm('¿Eliminar este elemento?')) up(lista, items.filter((_, j) => j !== i)) }
  const Atras = horizontal ? ArrowLeft : ArrowUp
  const Adelante = horizontal ? ArrowRight : ArrowDown
  return (
    <div className="ed-ui ed-barra-item" onClick={(e) => e.stopPropagation()}>
      <button type="button" onClick={() => mover(-1)} disabled={i === 0} aria-label="Mover atrás"><Atras size={15} /></button>
      <button type="button" onClick={() => mover(1)} disabled={i === items.length - 1} aria-label="Mover adelante"><Adelante size={15} /></button>
      <button type="button" onClick={duplicar} aria-label="Duplicar"><Copy size={15} /></button>
      {forma && <button type="button" onClick={() => setSel({ tipo: 'item', r: [...lista, i], forma })} aria-label="Más opciones"><SlidersHorizontal size={15} /></button>}
      <button type="button" className="ed-rojo" onClick={borrar} aria-label="Eliminar"><Trash2 size={15} /></button>
    </div>
  )
}

export function BotonAgregar({ lista, nuevo, children }) {
  const { c, up, editando } = useContenido()
  if (!editando) return null
  return (
    <button type="button" className="ed-ui ed-agregar" onClick={() => up(lista, [...(getIn(c, lista) || []), nuevo()])}>
      <Plus size={16} /> {children}
    </button>
  )
}

// Botón sobre una foto o video para cambiarlo.
export function BotonMedio({ r, etiqueta = 'Foto o video', aceptar }) {
  const { editando, setSel } = useContenido()
  if (!editando) return null
  return (
    <button type="button" className="ed-ui ed-medio" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setSel({ tipo: 'medio', r, etiqueta, aceptar }) }}>
      <ImagePlus size={15} /> Cambiar
    </button>
  )
}

// Barra de una sección completa: mover, ocultar, ajustes, añadir debajo.
export function BarraSeccion({ k, nombre, i, total, extraId, ajustes }) {
  const { c, up, setSel } = useContenido()
  const { orden, ocultas } = c.secciones
  const oculta = ocultas.includes(k)
  const mover = (d) => {
    const j = i + d
    if (j < 0 || j >= orden.length) return
    const n = [...orden]
    ;[n[i], n[j]] = [n[j], n[i]]
    up(['secciones', 'orden'], n)
  }
  const alternar = () => up(['secciones', 'ocultas'], oculta ? ocultas.filter((x) => x !== k) : [...ocultas, k])
  const nueva = () => {
    const id = uid()
    const n = [...orden]
    n.splice(i + 1, 0, `extra:${id}`)
    up(['extras'], [...c.extras, { id, titulo: 'Nueva sección', texto: 'Escribe aquí tu texto.', media: null, botonTexto: '', botonUrl: '', fondo: 'papel' }])
    up(['secciones', 'orden'], n)
  }
  const borrar = () => {
    if (!window.confirm('¿Eliminar esta sección libre?')) return
    up(['extras'], c.extras.filter((x) => x.id !== extraId))
    up(['secciones', 'orden'], orden.filter((x) => x !== k))
    up(['secciones', 'ocultas'], ocultas.filter((x) => x !== k))
  }
  return (
    <div className="ed-ui ed-barra-sec" onClick={(e) => e.stopPropagation()}>
      <span className="ed-nombre">{nombre}{oculta ? ' (oculta)' : ''}</span>
      <button type="button" onClick={() => mover(-1)} disabled={i === 0} aria-label="Subir sección"><ArrowUp size={15} /></button>
      <button type="button" onClick={() => mover(1)} disabled={i === total - 1} aria-label="Bajar sección"><ArrowDown size={15} /></button>
      <button type="button" onClick={alternar} aria-label={oculta ? 'Mostrar sección' : 'Ocultar sección'}>{oculta ? <Eye size={15} /> : <EyeOff size={15} />}</button>
      <button type="button" onClick={() => setSel({ tipo: 'seccion', forma: 'estilo', k, nombre })} aria-label="Colores de la sección"><Palette size={15} /></button>
      {ajustes && <button type="button" onClick={() => setSel(ajustes)} aria-label="Ajustes de la sección"><SlidersHorizontal size={15} /></button>}
      <button type="button" onClick={nueva} aria-label="Añadir sección libre debajo"><Plus size={15} /></button>
      {extraId && <button type="button" className="ed-rojo" onClick={borrar} aria-label="Eliminar sección"><Trash2 size={15} /></button>}
    </div>
  )
}
