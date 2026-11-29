import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, X, Grid3x3, Clapperboard, Repeat2, UserSquare2, ChevronDown, UserPlus, SendHorizontal, ExternalLink } from 'lucide-react'
import { useContenido } from '../contenido/ContenidoContext'
import { seguro } from '../contenido/util'
import Foto from './Foto'

const Avatar = ({ src, size }) => (
  <span className="ig-av" style={{ width: size, height: size }}>
    <Foto src={src} alt=""><img src="/logo.png" alt="" style={{ objectFit: 'contain', padding: '12%' }} /></Foto>
  </span>
)

function Chat({ d, usuario, volver, verPerfil }) {
  const [msgs, setMsgs] = useState([{ rol: 'bot', texto: d.bienvenida || '¡Hola! ¿En qué te ayudo?' }])
  const [txt, setTxt] = useState('')
  const [espera, setEspera] = useState(false)
  const fin = useRef(null)
  useEffect(() => { fin.current?.scrollIntoView({ block: 'end' }) }, [msgs, espera])
  async function enviar(t = txt) {
    t = t.trim().slice(0, 500)
    if (!t || espera) return
    const hist = [...msgs, { rol: 'yo', texto: t }]
    setMsgs(hist); setTxt(''); setEspera(true)
    try {
      const r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ mensajes: hist.slice(-10) }) })
      const j = await r.json().catch(() => null)
      if (!r.ok || !j?.respuesta) throw new Error()
      setMsgs([...hist, { rol: 'bot', texto: j.respuesta }])
    } catch {
      setMsgs([...hist, { rol: 'bot', texto: 'Ahora mismo no puedo responder. Escríbenos por el Instagram real y te contestamos.' }])
    } finally { setEspera(false) }
  }
  return (
    <>
      <div className="ig-cab">
        <button type="button" className="ig-ic" onClick={volver} aria-label="Volver al perfil"><ArrowLeft size={24} /></button>
        <Avatar src={d.avatar} size={32} /><strong>{usuario}</strong>
      </div>
      <div className="ig-cuerpo">
        <div className="ig-intro">
          <Avatar src={d.avatar} size={84} /><strong>{usuario}</strong>
          <span>{d.seguidores} seguidores · {d.publicaciones} publicaciones</span>
          <button type="button" className="ig-boton" style={{ flex: 'none', padding: '8px 18px' }} onClick={verPerfil}>Ver perfil</button>
        </div>
        <div className="ig-msgs">
          {msgs.map((m, i) => <div key={i} className={`ig-m ${m.rol}`}>{m.texto}</div>)}
          {espera && <div className="ig-m bot" aria-live="polite">Escribiendo…</div>}
          <div ref={fin} />
        </div>
        {msgs.length === 1 && (
          <div className="ig-sug">{(d.sugerencias || []).filter(Boolean).map((s) => <button key={s} type="button" onClick={() => enviar(s)}>{s}</button>)}</div>
        )}
      </div>
      <form className="ig-escribe" onSubmit={(e) => { e.preventDefault(); enviar() }}>
        <input value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Enviar mensaje…" maxLength={500} aria-label="Mensaje" />
        <button type="submit" disabled={!txt.trim() || espera} aria-label="Enviar"><SendHorizontal size={22} /></button>
      </form>
    </>
  )
}

// Réplica visual del perfil y los mensajes de Instagram (sin login) con chat de IA.
export default function InstagramPopup() {
  const { c, ig, setIg, cerrarIG } = useContenido()
  const d = c.instagram || {}
  const usuario = c.config.instagramUsuario || 'kroma'
  useEffect(() => {
    if (!ig.abierto) return undefined
    const k = (e) => e.key === 'Escape' && cerrarIG()
    document.addEventListener('keydown', k)
    const o = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = o }
  }, [ig.abierto])
  if (!ig.abierto) return null
  const vista = (v) => setIg({ abierto: true, vista: v })
  return (
    <div className="ig-fondo" role="dialog" aria-modal="true" aria-label="Instagram" onClick={cerrarIG}>
      <div className="ig-tel" onClick={(e) => e.stopPropagation()}>
        <div hidden={ig.vista !== 'perfil'} style={{ display: ig.vista === 'perfil' ? 'contents' : 'none' }}>
          <div className="ig-cab">
            <button type="button" className="ig-ic" onClick={cerrarIG} aria-label="Cerrar"><X size={24} /></button>
            <strong>{usuario}</strong>
          </div>
          <div className="ig-cuerpo">
            <div className="ig-perfil">
              <Avatar src={d.avatar} size={86} />
              <div className="ig-stats">
                <span><b>{d.publicaciones}</b>publicaciones</span>
                <span><b>{d.seguidores}</b>seguidores</span>
                <span><b>{d.siguiendo}</b>seguidos</span>
              </div>
            </div>
            <div className="ig-bio"><strong>{d.nombre}</strong>{d.bio}</div>
            <div className="ig-botones">
              <button type="button" className="ig-boton">Siguiendo <ChevronDown size={14} style={{ verticalAlign: '-2px' }} /></button>
              <button type="button" className="ig-boton" onClick={() => vista('chat')}>Mensaje</button>
              <button type="button" className="ig-boton" style={{ flex: '0 0 44px' }} aria-label="Sugerir cuentas"><UserPlus size={18} /></button>
            </div>
            <div className="ig-tabs" aria-hidden="true"><span><Grid3x3 size={24} /></span><span><Clapperboard size={24} /></span><span><Repeat2 size={24} /></span><span><UserSquare2 size={24} /></span></div>
            <div className="ig-grid">
              {(d.posts || []).map((p, i) => <div key={p.id || i} className="ig-post"><Foto src={p.media} alt="" /></div>)}
              {!(d.posts || []).length && Array.from({ length: 6 }, (_, i) => <div key={i} className="ig-post" />)}
            </div>
          </div>
        </div>
        <div hidden={ig.vista !== 'chat'} style={{ display: ig.vista === 'chat' ? 'contents' : 'none' }}>
          <Chat d={d} usuario={usuario} volver={() => vista('perfil')} verPerfil={() => vista('perfil')} />
        </div>
        <p className="ig-real"><a href={seguro(c.config.instagramUrl)} target="_blank" rel="noopener noreferrer">Abrir el Instagram real <ExternalLink size={12} /></a></p>
      </div>
    </div>
  )
}
