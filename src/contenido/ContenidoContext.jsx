import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { DEFAULTS } from './defaults'
import { fusionar, setIn } from './util'

const Ctx = createContext(null)
const CACHE = 'kroma_contenido_v1'
// Muestra al instante lo último que se vio (sin parpadeo) y se refresca desde el servidor.
const inicial = () => { try { const t = JSON.parse(localStorage.getItem(CACHE)); return t && typeof t === 'object' ? fusionar(DEFAULTS, t) : DEFAULTS } catch { return DEFAULTS } }

export function ContenidoProvider({ children }) {
  const [c, setC] = useState(inicial)
  const cRef = useRef(c)
  const edRef = useRef(false)
  const pasado = useRef([])
  const futuro = useRef([])
  const [nHistorial, setNHistorial] = useState({ atras: 0, adelante: 0 })
  const [cargado, setCargado] = useState(false)
  const [adminMontado, setAdminMontado] = useState(false)
  const [editando, setEditando] = useState(false) // modo editor visual activo
  const [ig, setIg] = useState({ abierto: false, vista: 'perfil' })
  const abrirIG = (vista = 'perfil') => setIg({ abierto: true, vista })
  const cerrarIG = () => setIg((x) => ({ ...x, abierto: false }))
  const [sel, setSel] = useState(null) // elemento abierto en el inspector
  edRef.current = editando

  const poner = (n) => { cRef.current = n; setC(n) }
  const marcar = () => setNHistorial({ atras: pasado.current.length, adelante: futuro.current.length })

  // Cambia una parte del contenido y guarda el estado anterior para poder deshacer.
  const up = (ruta, valor) => {
    const prev = cRef.current
    const n = setIn(prev, ruta, valor)
    if (n === prev) return
    pasado.current.push(prev)
    if (pasado.current.length > 80) pasado.current.shift()
    futuro.current = []
    poner(n)
    marcar()
  }
  const deshacer = () => {
    const prev = pasado.current.pop()
    if (!prev) return
    futuro.current.push(cRef.current)
    poner(prev)
    marcar()
  }
  const rehacer = () => {
    const sig = futuro.current.pop()
    if (!sig) return
    pasado.current.push(cRef.current)
    poner(sig)
    marcar()
  }
  // Reemplaza todo el contenido sin historial (al restaurar una versión).
  const reemplazar = (n) => { pasado.current = []; futuro.current = []; poner(n); marcar() }

  // Trae el contenido publicado al abrir, al volver a la pestaña y cada 15 s: una publicación llega sin recargar.
  useEffect(() => {
    let ultimo = ''
    const traer = (primera) =>
      fetch('/api/contenido', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!d || typeof d !== 'object' || !Object.keys(d).length) return
          const txt = JSON.stringify(d)
          if (txt === ultimo) return
          ultimo = txt
          try { localStorage.setItem(CACHE, txt) } catch {}
          if (pasado.current.length || edRef.current) return // se está editando: no pisarlo
          poner(fusionar(DEFAULTS, d))
        })
        .catch(() => {})
        .finally(() => primera && setCargado(true))
    traer(true)
    const ciclo = () => document.visibilityState === 'visible' && traer(false)
    const t = setInterval(ciclo, 15000)
    document.addEventListener('visibilitychange', ciclo)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', ciclo) }
  }, [])

  const valor = { c, up, deshacer, rehacer, reemplazar, nHistorial, cargado, adminMontado, setAdminMontado, editando, setEditando, sel, setSel, ig, setIg, abrirIG, cerrarIG }
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>
}

export const useContenido = () => useContext(Ctx)
