import { useEffect, useRef, useState } from 'react'
import { LogOut, Save, Eye, Undo2, Redo2, History, LayoutList, MousePointerClick, CalendarDays, MessageCircle } from 'lucide-react'
import { useContenido } from '../contenido/ContenidoContext'
import { DEFAULTS } from '../contenido/defaults'
import { fusionar } from '../contenido/util'
import { api } from './api'
import { Texto, AjustesAdmin } from './campos'
import { Secciones, Textos, EventosTab, ProductosTab, VideosTab, Apartados, Comentarios, Datos, Medios, TABS } from './pestanas'
import Inspector from './Inspector'
import './admin.css'
import './editor.css'

function Ingreso({ alEntrar, alCancelar }) {
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)
  async function enviar(e) {
    e.preventDefault()
    setCargando(true)
    setError('')
    try {
      const r = await api('/api/admin/login', { metodo: 'POST', cuerpo: { usuario, clave } })
      alEntrar(r)
    } catch (err) {
      setError(err.message)
    } finally {
      setCargando(false)
    }
  }
  return (
    <div className="adm-fondo" role="dialog" aria-modal="true" aria-label="Acceso">
      <form className="adm-login" onSubmit={enviar}>
        <img src="/logo.png" alt="Kroma" height="34" />
        <Texto etiqueta="Usuario" valor={usuario} onChange={setUsuario} />
        <label className="adm-campo">
          <span>Contraseña</span>
          <input type="password" autoComplete="current-password" value={clave} onChange={(e) => setClave(e.target.value)} />
        </label>
        {error && <p className="adm-error" role="alert">{error}</p>}
        <div className="adm-fila">
          <button className="adm-btn adm-primario" type="submit" disabled={cargando || !usuario || !clave}>{cargando ? 'Entrando…' : 'Entrar'}</button>
          <button className="adm-btn adm-btn-suave" type="button" onClick={alCancelar}>Cancelar</button>
        </div>
      </form>
    </div>
  )
}


function PanelCompleto({ c, up, sesion, tab, setTab, barra }) {
  const props = { c, up }
  const tabs = sesion.r2 ? TABS : TABS.filter(([id]) => id !== 'medios')
  return (
    <div className="adm" role="dialog" aria-modal="true" aria-label="Panel completo">
      {barra}
      <nav className="adm-tabs" aria-label="Apartados del panel">
        {tabs.map(([id, t]) => (
          <button key={id} type="button" aria-current={tab === id} onClick={() => setTab(id)}>{t}</button>
        ))}
      </nav>
      <div className="adm-contenido">
        {tab === 'secciones' && <Secciones {...props} />}
        {tab === 'textos' && <Textos {...props} />}
        {tab === 'eventos' && <EventosTab {...props} />}
        {tab === 'productos' && <ProductosTab {...props} />}
        {tab === 'videos' && <VideosTab {...props} />}
        {tab === 'apartados' && <Apartados {...props} />}
        {tab === 'comentarios' && <Comentarios {...props} />}
        {tab === 'datos' && <Datos {...props} />}
        {tab === 'medios' && <Medios />}
      </div>
    </div>
  )
}

function AdminInterno() {
  const { c, up, deshacer, rehacer, reemplazar, nHistorial, setAdminMontado, setEditando, sel, setSel } = useContenido()
  const [sesion, setSesion] = useState(undefined)
  const [modo, setModo] = useState('editor') // editor | vista | panel
  const [tab, setTab] = useState('secciones')
  const [estado, setEstado] = useState('')
  const guardado = useRef(JSON.stringify(c))
  const saliendo = useRef(false)
  const sucio = JSON.stringify(c) !== guardado.current
  const en = sesion && modo === 'editor'

  useEffect(() => { api('/api/admin/sesion').then((d) => setSesion(d)).catch(() => setSesion(null)) }, [])

  // El editor visual solo está activo con sesión y en modo «editor».
  useEffect(() => {
    setEditando(!!en)
    document.body.classList.toggle('modo-edicion', !!en)
    if (!en) setSel(null)
    return () => { setEditando(false); document.body.classList.remove('modo-edicion') }
  }, [en])

  useEffect(() => {
    document.body.classList.toggle('con-inspector', !!(en && sel))
    return () => document.body.classList.remove('con-inspector')
  }, [en, sel])

  // En modo editor los enlaces no navegan: se editan.
  useEffect(() => {
    if (!en) return undefined
    const alClic = (e) => {
      if (e.target.closest?.('.ed-ui')) return
      const a = e.target.closest?.('a[href]')
      if (a) e.preventDefault()
    }
    document.addEventListener('click', alClic, true)
    return () => document.removeEventListener('click', alClic, true)
  }, [en])

  async function guardar() {
    setEstado('Guardando…')
    try {
      await api('/api/admin/guardar', { metodo: 'POST', cuerpo: c })
      guardado.current = JSON.stringify(c)
      setEstado('Publicado')
    } catch (e) {
      setEstado(`No se guardó: ${e.message}`)
    }
  }
  const guardarRef = useRef(guardar)
  guardarRef.current = guardar

  // Atajos: Ctrl/Cmd+Z deshacer, Ctrl/Cmd+Shift+Z rehacer, Ctrl/Cmd+S publicar.
  useEffect(() => {
    if (!sesion) return undefined
    const tecla = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return
      const k = e.key.toLowerCase()
      const editable = e.target.closest?.('input, textarea, select, [contenteditable]')
      if (k === 's') { e.preventDefault(); guardarRef.current() }
      else if (k === 'z' && !editable) { e.preventDefault(); e.shiftKey ? rehacer() : deshacer() }
      else if (k === 'y' && !editable) { e.preventDefault(); rehacer() }
    }
    window.addEventListener('keydown', tecla)
    return () => window.removeEventListener('keydown', tecla)
  }, [sesion])

  useEffect(() => {
    if (!sucio) return undefined
    const aviso = (e) => { if (saliendo.current) return; e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [sucio])

  async function restaurar() {
    if (!window.confirm('¿Volver a la versión publicada antes de la última?')) return
    try {
      const d = await api('/api/admin/restaurar', { metodo: 'POST' })
      const nuevo = fusionar(DEFAULTS, d)
      reemplazar(nuevo)
      guardado.current = JSON.stringify(nuevo)
      setEstado('Versión anterior restaurada')
    } catch (e) { setEstado(e.message) }
  }
  async function salir() {
    if (sucio && !window.confirm('Hay cambios sin publicar. ¿Salir y descartarlos?')) return
    try { await api('/api/admin/logout', { metodo: 'POST' }) } catch {}
    if (sucio) { saliendo.current = true; window.location.reload() }
    else setAdminMontado(false)
  }

  if (sesion === undefined) return null
  if (!sesion) return <Ingreso alEntrar={setSesion} alCancelar={() => setAdminMontado(false)} />

  if (modo === 'vista') {
    return (
      <div className="adm-flotante" role="region" aria-label="Vista previa">
        <span>Vista previa{sucio ? ' (sin publicar)' : ''}</span>
        <button type="button" className="adm-btn" onClick={() => setModo('editor')}><MousePointerClick size={16} /> Volver a editar</button>
        {sucio && <button type="button" className="adm-btn adm-primario" onClick={guardar}>Publicar</button>}
      </div>
    )
  }

  const textoEstado = estado || (sucio ? 'Cambios sin publicar' : 'Todo publicado')
  const barra = (
    <header className="ed-ui adm-barra-sup adm-barra-fija">
      <div className="adm-marca"><strong>Editor Kroma</strong><small>{sesion.usuario}</small></div>
      <p className="adm-estado-barra" role="status" aria-live="polite">{textoEstado}</p>
      <div className="adm-fila">
        <button type="button" className="adm-btn adm-btn-suave" onClick={deshacer} disabled={!nHistorial.atras} title="Deshacer (Ctrl+Z)" aria-label="Deshacer"><Undo2 size={16} /></button>
        <button type="button" className="adm-btn adm-btn-suave" onClick={rehacer} disabled={!nHistorial.adelante} title="Rehacer (Ctrl+Mayús+Z)" aria-label="Rehacer"><Redo2 size={16} /></button>
        {modo === 'editor' ? (
          <>
            <button type="button" className="adm-btn adm-btn-suave" onClick={() => setSel({ tipo: 'seccion', forma: 'datos' })} title="Fecha, hora, lugar, Instagram y metas"><CalendarDays size={16} /><span>Datos</span></button>
            <button type="button" className="adm-btn adm-btn-suave" onClick={() => setSel({ tipo: 'seccion', forma: 'instagram' })} title="Ventana de Instagram y contexto de la IA"><MessageCircle size={16} /><span>Instagram</span></button>
            <button type="button" className="adm-btn adm-btn-suave" onClick={() => setModo('vista')}><Eye size={16} /><span>Vista</span></button>
            <button type="button" className="adm-btn adm-btn-suave" onClick={() => setModo('panel')}><LayoutList size={16} /><span>Panel</span></button>
          </>
        ) : (
          <button type="button" className="adm-btn adm-btn-suave" onClick={() => setModo('editor')}><MousePointerClick size={16} /><span>Volver al editor</span></button>
        )}
        <button type="button" className="adm-btn adm-btn-suave" onClick={restaurar} title="Volver a la versión publicada anterior"><History size={16} /><span>Anterior</span></button>
        <button type="button" className="adm-btn adm-primario" onClick={guardar} disabled={!sucio}><Save size={16} /><span>Publicar</span></button>
        <button type="button" className="adm-btn adm-btn-suave" onClick={salir} aria-label="Salir"><LogOut size={16} /></button>
      </div>
    </header>
  )

  return (
    <AjustesAdmin.Provider value={{ r2: !!sesion.r2 }}>
      {modo === 'panel' ? (
        <PanelCompleto c={c} up={up} sesion={sesion} tab={tab} setTab={setTab} barra={barra} />
      ) : (
        <>
          {barra}
          {sel && <Inspector />}
        </>
      )}
    </AjustesAdmin.Provider>
  )
}

export default function Admin() {
  const { cargado } = useContenido()
  // Espera a tener el contenido publicado para no editar (ni publicar) sobre los valores por defecto.
  if (!cargado) return <div className="adm-flotante" role="status">Cargando contenido…</div>
  return <AdminInterno />
}
