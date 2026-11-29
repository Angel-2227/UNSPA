import { createContext, useContext, useRef, useState } from 'react'
import { ArrowUp, ArrowDown, Trash2, Upload, X, Plus } from 'lucide-react'
import { subir } from './api'
import { esVideo, medioSeguro, esDrive, idDrive } from '../contenido/util'

export const AjustesAdmin = createContext({ r2: false })

export function Texto({ etiqueta, valor, onChange, area, ayuda, placeholder }) {
  const comun = { value: valor ?? '', placeholder, onChange: (e) => onChange(e.target.value) }
  return (
    <label className="adm-campo">
      <span>{etiqueta}</span>
      {area ? <textarea rows={4} {...comun} /> : <input type="text" {...comun} />}
      {ayuda && <small>{ayuda}</small>}
    </label>
  )
}

export function Selector({ etiqueta, valor, onChange, opciones }) {
  return (
    <label className="adm-campo">
      <span>{etiqueta}</span>
      <select value={valor ?? ''} onChange={(e) => onChange(e.target.value)}>
        {opciones.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  )
}

export function Color({ etiqueta, valor, onChange }) {
  return (
    <div className="adm-campo">
      <span>{etiqueta}</span>
      <div className="adm-fila">
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(valor || '') ? valor : '#ffffff'} onChange={(e) => onChange(e.target.value)} aria-label={etiqueta} style={{ width: 54, height: 36, padding: 2 }} />
        <button type="button" className="adm-btn adm-btn-suave" onClick={() => onChange(null)} disabled={!valor}>Quitar color</button>
      </div>
    </div>
  )
}

export function Casilla({ etiqueta, valor, onChange }) {
  return (
    <label className="adm-casilla">
      <input type="checkbox" checked={!!valor} onChange={(e) => onChange(e.target.checked)} />
      <span>{etiqueta}</span>
    </label>
  )
}

export function Medio({ etiqueta, valor, onChange, aceptar = 'image/*,video/*', ayuda }) {
  const { r2 } = useContext(AjustesAdmin)
  const entrada = useRef(null)
  const [progreso, setProgreso] = useState(null)
  const [error, setError] = useState('')
  const url = medioSeguro(valor)
  const esDriveTok = typeof valor === 'string' && /^drive-(img|video):/.test(valor)
  const mixto = aceptar.includes('image') && aceptar.includes('video')

  function cambiar(txt) {
    const t = txt.trim()
    if (esDrive(t)) {
      const id = idDrive(t)
      if (id) return onChange(`drive-${aceptar === 'video/*' ? 'video' : 'img'}:${id}`)
    }
    onChange(txt || null)
  }

  async function elegir(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setError('')
    setProgreso(0)
    try {
      const r = await subir(f, setProgreso)
      onChange(r.url)
    } catch (err) {
      setError(err.message)
    } finally {
      setProgreso(null)
    }
  }

  const miniatura = !url ? null : url.startsWith('drive-img:') ? (
    <img src={`https://drive.google.com/thumbnail?id=${url.slice(10)}&sz=w200`} alt="" referrerPolicy="no-referrer" />
  ) : url.startsWith('drive-video:') ? <small>Video de Drive</small> : url.startsWith('youtube:') ? <small>YouTube</small> : esVideo(url) ? (
    <video src={url} muted playsInline preload="metadata" />
  ) : <img src={url} alt="" />

  return (
    <div className="adm-campo">
      <span>{etiqueta}</span>
      <div className="adm-medio">
        {miniatura && <div className="adm-miniatura">{miniatura}</div>}
        <div className="adm-medio-ctrl">
          <input type="text" value={valor ?? ''} placeholder="Pega aquí el enlace de Google Drive (o https://…)" onChange={(e) => cambiar(e.target.value)} />
          {esDriveTok && mixto && (
            <label className="adm-campo">
              <span>El archivo de Drive es…</span>
              <select value={valor.startsWith('drive-video') ? 'video' : 'img'} onChange={(e) => onChange(`drive-${e.target.value}:${idDrive(valor)}`)}>
                <option value="img">Una imagen</option>
                <option value="video">Un video</option>
              </select>
            </label>
          )}
          <div className="adm-fila">
            {r2 && (
              <button type="button" className="adm-btn" onClick={() => entrada.current?.click()} disabled={progreso !== null}>
                <Upload size={16} /> {progreso !== null ? `Subiendo ${progreso}%` : 'Subir archivo'}
              </button>
            )}
            {valor && <button type="button" className="adm-btn adm-btn-suave" onClick={() => onChange(null)}><X size={16} /> Quitar</button>}
          </div>
          <input ref={entrada} type="file" accept={aceptar} hidden onChange={elegir} />
          {progreso !== null && <div className="adm-barra"><i style={{ width: `${progreso}%` }} /></div>}
          {error && <p className="adm-error" role="alert">{error}</p>}
          <small>{ayuda || 'En Drive: Compartir → Acceso general → «Cualquier persona con el enlace» (Lector). Copia el enlace y pégalo aquí.'}</small>
        </div>
      </div>
    </div>
  )
}

export function Lista({ items, onChange, nuevo, titulo, children, agregar = 'Añadir' }) {
  const mover = (i, d) => {
    const j = i + d
    if (j < 0 || j >= items.length) return
    const copia = [...items]
    ;[copia[i], copia[j]] = [copia[j], copia[i]]
    onChange(copia)
  }
  return (
    <div className="adm-lista">
      {items.map((it, i) => (
        <div className="adm-item" key={it.id || i}>
          <header>
            <strong>{titulo(it, i)}</strong>
            <div className="adm-fila">
              <button type="button" className="adm-icono" onClick={() => mover(i, -1)} aria-label="Subir" disabled={i === 0}><ArrowUp size={16} /></button>
              <button type="button" className="adm-icono" onClick={() => mover(i, 1)} aria-label="Bajar" disabled={i === items.length - 1}><ArrowDown size={16} /></button>
              <button type="button" className="adm-icono adm-peligro" onClick={() => window.confirm('¿Eliminar este elemento?') && onChange(items.filter((_, j) => j !== i))} aria-label="Eliminar"><Trash2 size={16} /></button>
            </div>
          </header>
          <div className="adm-cuerpo">
            {children(it, (k, v) => onChange(items.map((x, j) => (j === i ? { ...x, [k]: v } : x))), i)}
          </div>
        </div>
      ))}
      <button type="button" className="adm-btn" onClick={() => onChange([...items, nuevo()])}><Plus size={16} /> {agregar}</button>
    </div>
  )
}
