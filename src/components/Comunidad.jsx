import { useEffect, useState } from 'react'
import { Heart, MessageCircle, Share2, Send } from 'lucide-react'
import { useContenido } from '../contenido/ContenidoContext'
import { comentariosRespaldo } from '../data/comentarios'
import { seguro } from '../contenido/util'
import { E } from '../editor/E'

const fondos = ['#F8DCE8', '#D6EFFA', '#EAF1C4', '#FBE3C4']
const colores = ['#CA2F79', '#2AB0E6', '#BDD257', '#0F0F0F']

function hash(s) {
  let h = 0
  for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return h
}

function Voz({ c }) {
  const h = hash(c.usuario)
  const [gusta, setGusta] = useState(false)
  const base = 4 + (h % 90)
  return (
    <article className="voz" style={{ background: fondos[h % fondos.length] }}>
      <p className="voz-texto">{c.texto}</p>
      <footer>
        <span className="avatar" style={{ background: colores[h % colores.length], color: h % colores.length === 2 ? '#0F0F0F' : '#fff' }} aria-hidden="true">
          {c.usuario.charAt(0).toUpperCase()}
        </span>
        <span className="voz-usuario">@{c.usuario}</span>
        <button className={`voz-like${gusta ? ' activo' : ''}`} aria-pressed={gusta} onClick={() => setGusta(!gusta)} aria-label={`Me gusta el comentario de ${c.usuario}`}>
          <Heart size={16} fill={gusta ? 'currentColor' : 'none'} /> {base + (gusta ? 1 : 0)}
        </button>
      </footer>
    </article>
  )
}

export default function Comunidad() {
  const { c, editando, setSel } = useContenido()
  const t = c.textos.comunidad
  const modo = c.comentarios?.modo || 'ia'
  const manuales = c.comentarios?.lista || []
  const [generados, setGenerados] = useState(comentariosRespaldo)
  const [propios, setPropios] = useState([])
  const [texto, setTexto] = useState('')
  const [verTodos, setVerTodos] = useState(false)
  const [meGusta, setMeGusta] = useState(false)
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    if (modo === 'manual') return undefined
    const ctrl = new AbortController()
    const tiempo = setTimeout(() => ctrl.abort(), 7000)
    fetch('/api/comentarios', { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => {
        if (Array.isArray(d.comentarios) && d.comentarios.length >= 3) setGenerados(d.comentarios)
      })
      .catch(() => {})
      .finally(() => clearTimeout(tiempo))
    return () => { ctrl.abort(); clearTimeout(tiempo) }
  }, [modo])

  const base = modo === 'manual' ? manuales : modo === 'mixto' ? [...manuales, ...generados] : generados
  const todos = [...propios, ...base]
  const visibles = verTodos ? todos : todos.slice(0, 3)

  function enviar(e) {
    e.preventDefault()
    const t = texto.trim()
    if (!t) return
    setPropios([{ usuario: 'tu_comentario', texto: t.slice(0, 140) }, ...propios])
    setTexto('')
    setAviso('Comentario publicado')
  }

  async function compartir() {
    const datos = { title: 'KROMA: Esta pared también es tuya', text: c.config.subtitulo, url: window.location.href }
    try {
      if (navigator.share) await navigator.share(datos)
      else {
        await navigator.clipboard.writeText(datos.url)
        setAviso('Enlace copiado')
      }
    } catch { /* la persona canceló */ }
  }

  return (
    <section className="seccion" id="comunidad" aria-labelledby="t-comunidad">
      <h2 id="t-comunidad" className="titulo-bloque">
        <E r={['textos', 'comunidad', 'titulo']} /> <Heart className="titulo-corazon" size={26} fill="#CA2F79" aria-hidden="true" />
      </h2>
      <div className="voces">
        {visibles.map((c, i) => <Voz key={`${c.usuario}-${i}`} c={c} />)}
      </div>
      <div className="inter">
        <div className="inter-acciones">
          <button className={`inter-btn${meGusta ? ' activo' : ''}`} aria-pressed={meGusta} onClick={() => setMeGusta(!meGusta)}>
            <Heart size={18} fill={meGusta ? 'currentColor' : 'none'} /> {(1248 + (meGusta ? 1 : 0)).toLocaleString('es-CO')}
          </button>
          <span className="inter-dato"><MessageCircle size={18} /> {86 + propios.length}</span>
          <button className="inter-btn" onClick={compartir}><Share2 size={18} /> 214</button>
          <a className="inter-btn" href={seguro(c.config.instagramUrl)} target="_blank" rel="noopener noreferrer"><Send size={18} /> Mensaje</a>
        </div>
        <form className="inter-form" onSubmit={enviar}>
          <label className="sr" htmlFor="coment">Escribe un comentario</label>
          <input id="coment" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={140} placeholder={t.placeholder} />
          <button className="btn btn-primario btn-chico" type="submit">Comentar</button>
        </form>
        <p className="sr" role="status" aria-live="polite">{aviso}</p>
        {todos.length > 3 && (
          <button className="btn-texto" onClick={() => setVerTodos(!verTodos)}>{verTodos ? 'Ver menos' : 'Ver más comentarios'}</button>
        )}
      </div>
      {(t.nota || editando) && <E as="p" multi className="nota" r={['textos', 'comunidad', 'nota']} ph="Nota al pie (vacía = oculta)" />}
      {editando && (
        <p className="ed-ui ed-aviso">
          Comentarios: {modo === 'ia' ? 'generados con IA' : modo === 'manual' ? 'escritos por ti' : 'los tuyos primero y luego IA'}.{' '}
          <button type="button" onClick={() => setSel({ tipo: 'seccion', forma: 'comentarios' })}>Gestionar comentarios</button>
        </p>
      )}
    </section>
  )
}
