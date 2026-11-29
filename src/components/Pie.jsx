import { useRef } from 'react'
import { useContenido } from '../contenido/ContenidoContext'
import { E } from '../editor/E'

// El logo del pie es la entrada discreta al panel: tres toques seguidos.
export default function Pie() {
  const { c, setAdminMontado } = useContenido()
  const toques = useRef([])

  function tocar() {
    const ahora = Date.now()
    toques.current = [...toques.current.filter((t) => ahora - t < 1500), ahora]
    if (toques.current.length >= 3) {
      toques.current = []
      setAdminMontado(true)
    }
  }

  return (
    <footer className="pie">
      <button type="button" className="pie-logo" onClick={tocar} aria-label="Kroma">
        <img src="/logo.png" alt="" width="84" height="32" draggable="false" />
      </button>
      <E as="p" multi r={['textos', 'pie', 'texto']} />
    </footer>
  )
}
