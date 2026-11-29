import { useRef, useState } from 'react'
import { Move, RotateCcw, Check, Minimize2, Maximize2 } from 'lucide-react'
import { useContenido } from '../contenido/ContenidoContext'
import { getIn } from '../contenido/util'

// El ajuste vive junto al dato (p. ej. «imagen» → «imagen__v»), así viaja con el elemento al moverlo o duplicarlo.
export const claveV = (r) => [...r.slice(0, -1), `${r[r.length - 1]}__v`]
const rango = (n, a, b) => Math.min(b, Math.max(a, n))
const limite = (z, fit) => (fit === 'contain' ? 50 * Math.max(z, 1) : Math.max(0, z - 1) * 50)

// Marco de una foto o video: tamaño (esquina), zoom, movimiento y «completa / rellenar».
export default function Marco({ r, className = '', style, children }) {
  const { c, up, editando } = useContenido()
  const v = getIn(c, claveV(r)) || {}
  const [enc, setEnc] = useState(false)
  const [live, setLive] = useState(null)
  const ref = useRef(null)
  const punteros = useRef(new Map())
  const rueda_ = useRef(null)
  const w = live?.w ?? v.w, h = live?.h ?? v.h
  const z = live?.z ?? v.z ?? 1, x = live?.x ?? v.x ?? 0, y = live?.y ?? v.y ?? 0, fit = v.fit || 'cover'
  const guardar = (p) => { const n = { ...v, ...p }; Object.keys(n).forEach((k) => n[k] == null && delete n[k]); up(claveV(r), Object.keys(n).length ? n : undefined) }

  const estilo = {
    ...style,
    ...(w ? { width: w, maxWidth: '100%' } : {}),
    ...(h ? { height: h, aspectRatio: 'auto', minHeight: 0 } : {}),
    '--z': z, '--x': `${x}%`, '--y': `${y}%`, '--fit': fit,
  }
  if (!editando) return <div className={`${className} marco-v`} style={estilo}>{children}</div>

  const ajustar = (nz, nx = x, ny = y) => {
    nz = rango(nz, 0.5, 6)
    const l = limite(nz, fit)
    return { z: nz, x: rango(nx, -l, l), y: rango(ny, -l, l) }
  }
  // Mover (arrastrar) y zoom (pellizco o rueda)
  const abajo = (e) => { e.currentTarget.setPointerCapture(e.pointerId); punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY }) }
  const mueve = (e) => {
    const p = punteros.current.get(e.pointerId); if (!p) return
    const R = ref.current.getBoundingClientRect()
    const base = live || { z, x, y }
    if (punteros.current.size === 2) {
      const [a, b] = [...punteros.current.values()]
      const antes = Math.hypot(a.x - b.x, a.y - b.y)
      punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const [a2, b2] = [...punteros.current.values()]
      const ahora = Math.hypot(a2.x - b2.x, a2.y - b2.y)
      if (antes) setLive(ajustar(base.z * (ahora / antes), base.x, base.y))
    } else {
      setLive(ajustar(base.z, base.x + ((e.clientX - p.x) / R.width) * 100, base.y + ((e.clientY - p.y) / R.height) * 100))
      punteros.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    }
  }
  const arriba = (e) => { punteros.current.delete(e.pointerId); if (!punteros.current.size && live) { guardar({ z: +live.z.toFixed(3), x: +live.x.toFixed(2), y: +live.y.toFixed(2) }); setLive(null) } }
  const rueda = (e) => { e.preventDefault(); const a = ajustar(z * Math.exp(-e.deltaY * 0.002), x, y); guardar({ z: +a.z.toFixed(3), x: +a.x.toFixed(2), y: +a.y.toFixed(2) }) }
  const slider = (nz) => { const a = ajustar(nz); guardar({ z: +a.z.toFixed(3), x: a.x, y: a.y }) }
  // Cambiar tamaño desde la esquina
  const redim = (e) => {
    e.preventDefault(); e.stopPropagation()
    const R = ref.current.getBoundingClientRect()
    const ini = { cx: e.clientX, cy: e.clientY, w: R.width, h: R.height }
    const mv = (ev) => setLive((l) => ({ ...(l || {}), w: Math.round(Math.max(80, ini.w + ev.clientX - ini.cx)), h: Math.round(Math.max(80, ini.h + ev.clientY - ini.cy)) }))
    const fin = (ev) => {
      window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', fin)
      guardar({ w: Math.round(Math.max(80, ini.w + ev.clientX - ini.cx)), h: Math.round(Math.max(80, ini.h + ev.clientY - ini.cy)) }); setLive(null)
    }
    window.addEventListener('pointermove', mv); window.addEventListener('pointerup', fin)
  }
  const refRueda = (el) => { ref.current = el; if (el && !el._r) { el._r = 1; el.addEventListener('wheel', (ev) => { if (el.dataset.enc) rueda_.current(ev) }, { passive: false }) } }
  rueda_.current = rueda

  return (
    <div ref={refRueda} data-enc={enc ? '1' : undefined} className={`${className} marco-v ed-marco${enc ? ' ed-enc-on' : ''}`} style={estilo}>
      {children}
      {enc && <div className="ed-ui ed-enc" onPointerDown={abajo} onPointerMove={mueve} onPointerUp={arriba} onPointerCancel={arriba} />}
      <div className="ed-ui ed-marco-bar" onClick={(e) => e.stopPropagation()}>
        <button type="button" className={enc ? 'on' : ''} onClick={() => setEnc(!enc)} title="Mover y hacer zoom a la imagen dentro del marco">
          {enc ? <Check size={14} /> : <Move size={14} />} {enc ? 'Listo' : 'Encuadrar'}
        </button>
        {enc && (
          <>
            <input type="range" min="0.5" max="6" step="0.05" value={z} onChange={(e) => slider(+e.target.value)} aria-label="Zoom" />
            <button type="button" onClick={() => { const f = fit === 'cover' ? 'contain' : 'cover'; guardar({ fit: f === 'cover' ? null : f, z: 1, x: 0, y: 0 }) }} title={fit === 'cover' ? 'Mostrar la foto completa' : 'Rellenar el marco'}>
              {fit === 'cover' ? <Minimize2 size={14} /> : <Maximize2 size={14} />} {fit === 'cover' ? 'Completa' : 'Rellenar'}
            </button>
            <button type="button" onClick={() => guardar({ z: null, x: null, y: null, fit: null })} title="Quitar zoom y movimiento"><RotateCcw size={14} /></button>
          </>
        )}
        {(v.w || v.h) && <button type="button" onClick={() => guardar({ w: null, h: null })} title="Volver al tamaño original">Tamaño ↺</button>}
      </div>
      <span className="ed-ui ed-redim" onPointerDown={redim} title="Arrastra para cambiar el tamaño" />
    </div>
  )
}
