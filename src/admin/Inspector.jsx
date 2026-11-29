import { useEffect } from 'react'
import { X } from 'lucide-react'
import { useContenido } from '../contenido/ContenidoContext'
import { getIn } from '../contenido/util'
import { claveV } from '../editor/Marco'
import { Texto, Selector, Casilla, Medio, Color } from './campos'
import { Comentarios, Datos, COLORES, FONDOS } from './pestanas'

const TIPOS_DIBUJO = [['cuaderno', 'Cuaderno'], ['stickers', 'Stickers'], ['otro', 'Stickers (genérico)']]

function AjustesTexto({ r }) {
  const { c, up } = useContenido()
  const k = claveV(r)
  const v = getIn(c, k) || {}
  const poner = (p) => { const n = { ...v, ...p }; Object.keys(n).forEach((x) => (n[x] == null || n[x] === '') && delete n[x]); up(k, Object.keys(n).length ? n : undefined) }
  return (
    <>
      <label className="adm-campo"><span>Tamaño del texto: {Math.round((v.s || 1) * 100)}%</span>
        <input type="range" min="0.4" max="3" step="0.05" value={v.s || 1} onChange={(e) => poner({ s: +e.target.value === 1 ? null : +e.target.value })} /></label>
      <label className="adm-campo"><span>Ancho máximo: {v.w ? `${v.w}px` : 'automático'}</span>
        <input type="range" min="0" max="1200" step="10" value={v.w || 0} onChange={(e) => poner({ w: +e.target.value || null })} /></label>
      <Color etiqueta="Color del texto" valor={v.col} onChange={(x) => poner({ col: x })} />
      <div className="adm-campo"><span>Alineación</span>
        <div className="adm-fila">{[['left', 'Izquierda'], ['center', 'Centro'], ['right', 'Derecha']].map(([a, t]) => (
          <button key={a} type="button" className={`adm-btn ${v.a === a ? 'adm-primario' : 'adm-btn-suave'}`} onClick={() => poner({ a: v.a === a ? null : a })}>{t}</button>))}</div></div>
      <button type="button" className="adm-btn adm-btn-suave" onClick={() => up(k, undefined)}>Restablecer texto</button>
    </>
  )
}

function FormaEstilo({ k }) {
  const { c, up } = useContenido()
  const estilos = c.secciones.estilos || {}
  const e = estilos[k] || {}
  const poner = (x) => { const n = { ...e, ...x }; Object.keys(n).forEach((q) => !n[q] && delete n[q]); up(['secciones', 'estilos'], { ...estilos, [k]: n }) }
  return (
    <>
      <Color etiqueta="Color de fondo de la sección" valor={e.bg} onChange={(v) => poner({ bg: v })} />
      <Color etiqueta="Color de todas las tarjetas de la sección" valor={e.card} onChange={(v) => poner({ card: v })} />
      <small>Una tarjeta con color propio (en sus opciones) tiene prioridad sobre este.</small>
    </>
  )
}

function FormaInstagram() {
  const { c, up, abrirIG } = useContenido()
  const d = c.instagram || {}
  const set = (k, v) => up(['instagram', k], v)
  const posts = d.posts || []
  const ctx = c.ia?.contexto || ''
  const cargar = async (ev) => {
    const f = ev.target.files?.[0]; ev.target.value = ''
    if (f) up(['ia', 'contexto'], `${ctx ? `${ctx}\n\n` : ''}${await f.text()}`.slice(0, 12000))
  }
  return (
    <>
      <Casilla etiqueta="Abrir esta ventana al tocar los botones de Instagram" valor={d.popup !== false} onChange={(v) => set('popup', v)} />
      <button type="button" className="adm-btn adm-btn-suave" onClick={() => abrirIG('perfil')}>Ver la ventana</button>
      <Medio etiqueta="Foto de perfil" valor={d.avatar} onChange={(v) => set('avatar', v)} aceptar="image/*" />
      <Texto etiqueta="Nombre" valor={d.nombre} onChange={(v) => set('nombre', v)} />
      <Texto area etiqueta="Biografía" valor={d.bio} onChange={(v) => set('bio', v)} />
      <Texto etiqueta="Publicaciones" valor={d.publicaciones} onChange={(v) => set('publicaciones', v)} />
      <Texto etiqueta="Seguidores" valor={d.seguidores} onChange={(v) => set('seguidores', v)} />
      <Texto etiqueta="Seguidos" valor={d.siguiendo} onChange={(v) => set('siguiendo', v)} />
      <strong>Publicaciones (cuadrícula)</strong>
      {posts.map((p, i) => (
        <div key={p.id || i}>
          <Medio etiqueta={`Publicación ${i + 1}`} valor={p.media} onChange={(v) => up(['instagram', 'posts', i, 'media'], v)} />
          <button type="button" className="adm-btn adm-btn-suave" onClick={() => set('posts', posts.filter((_, j) => j !== i))}>Quitar</button>
        </div>
      ))}
      <button type="button" className="adm-btn adm-btn-suave" onClick={() => set('posts', [...posts, { id: Math.random().toString(36).slice(2, 8), media: null }])}>Añadir publicación</button>
      <strong>Chat con IA</strong>
      <Texto area etiqueta="Mensaje de bienvenida" valor={d.bienvenida} onChange={(v) => set('bienvenida', v)} />
      <Texto area etiqueta="Preguntas sugeridas (una por línea)" valor={(d.sugerencias || []).join('\n')} onChange={(v) => set('sugerencias', v.split('\n'))} />
      <Texto area etiqueta="Información del evento para la IA" valor={ctx} onChange={(v) => up(['ia', 'contexto'], v.slice(0, 12000))} ayuda="Escribe o pega todo lo que la IA debe saber: fecha, lugar, reglas, materiales, horarios, preguntas frecuentes. Solo responderá con esto. Recuerda Publicar para que se aplique." />
      <label className="adm-campo"><span>O carga un archivo de texto (.txt, .md, .csv)</span><input type="file" accept=".txt,.md,.csv,.json,text/*" onChange={cargar} /></label>
      <small>{ctx.length} / 12000 caracteres</small>
    </>
  )
}

function FormaEvento({ it, set }) {
  return (
    <>
      <Medio etiqueta="Foto o video de portada" valor={it.imagen} onChange={(v) => set('imagen', v)} />
      <Selector etiqueta="Color de la portada" valor={it.color} onChange={(v) => set('color', v)} opciones={COLORES} />
      <Color etiqueta="Color de fondo de la tarjeta" valor={it.bg} onChange={(v) => set('bg', v)} />
      <Texto etiqueta="Enlace de la flecha (opcional)" valor={it.enlace} onChange={(v) => set('enlace', v)} placeholder="https://… (vacío: Instagram o «Cómo participar»)" />
      <Casilla etiqueta="Tarjeta grande (destacado)" valor={it.destacado} onChange={(v) => set('destacado', v)} />
    </>
  )
}

function FormaProducto({ it, set }) {
  return (
    <>
      <Medio etiqueta="Foto del producto" valor={it.imagen} onChange={(v) => set('imagen', v)} aceptar="image/*" ayuda="Sin foto se muestra un dibujo." />
      <Color etiqueta="Color de fondo de la tarjeta" valor={it.bg} onChange={(v) => set('bg', v)} />
      <Selector etiqueta="Dibujo si no hay foto" valor={it.tipo} onChange={(v) => set('tipo', v)} opciones={TIPOS_DIBUJO} />
    </>
  )
}

function FormaVideo({ it, set }) {
  const tipo = it.tipo || 'drive'
  return (
    <>
      <Selector etiqueta="Dónde está el video" valor={tipo} onChange={(v) => set('tipo', v)} opciones={[['drive', 'Google Drive (enlace)'], ['youtube', 'YouTube (enlace o id)'], ['mp4', 'Enlace directo a un MP4']]} />
      {tipo === 'drive' && <Texto etiqueta="Enlace de Google Drive" valor={it.src} onChange={(v) => set('src', v)} placeholder="https://drive.google.com/file/d/…/view" ayuda="En Drive: Compartir → Acceso general → «Cualquier persona con el enlace» (Lector)." />}
      {tipo === 'youtube' && <Texto etiqueta="Enlace o id de YouTube" valor={it.src} onChange={(v) => set('src', v)} placeholder="https://youtu.be/…" />}
      {tipo === 'mp4' && (
        <>
          <Medio etiqueta="Video (enlace https)" valor={it.src} onChange={(v) => set('src', v)} aceptar="video/*" ayuda="Debe ser un enlace directo a un archivo de video." />
          <Medio etiqueta="Imagen de portada (opcional)" valor={it.poster} onChange={(v) => set('poster', v)} aceptar="image/*" />
        </>
      )}
      <Selector etiqueta="Color de fondo" valor={it.color} onChange={(v) => set('color', v)} opciones={COLORES} />
      <Casilla etiqueta="Con sonido" valor={it.sonido !== false} onChange={(v) => set('sonido', v)} />
      <small>Sin sonido: en MP4 se ocultan los controles de volumen; en YouTube arranca silenciado, pero la persona puede activarlo; en Drive no se puede controlar.</small>
    </>
  )
}

function FormaExtra({ it, set }) {
  return (
    <>
      <Medio etiqueta="Imagen o video" valor={it.media} onChange={(v) => set('media', v)} />
      <Texto etiqueta="Enlace del botón" valor={it.botonUrl} onChange={(v) => set('botonUrl', v)} placeholder="https://…" ayuda="El texto del botón se escribe directamente en la página." />
      <Selector etiqueta="Color de fondo" valor={it.fondo} onChange={(v) => set('fondo', v)} opciones={FONDOS} />
    </>
  )
}

const FORMAS = {
  evento: ['Evento', FormaEvento],
  producto: ['Producto', FormaProducto],
  video: ['Video', FormaVideo],
  extra: ['Sección libre', FormaExtra],
}

export default function Inspector() {
  const { c, up, sel, setSel } = useContenido()
  const item = sel?.tipo === 'item' ? getIn(c, sel.r) : null
  const perdido = sel?.tipo === 'item' && !item
  useEffect(() => { if (perdido) setSel(null) }, [perdido, setSel])
  if (!sel || perdido) return null

  let titulo = ''
  let cuerpo = null
  if (sel.forma === 'estilo') {
    titulo = `Colores: ${sel.nombre || 'sección'}`
    cuerpo = <FormaEstilo k={sel.k} />
  } else if (sel.forma === 'instagram') {
    titulo = 'Ventana de Instagram y chat con IA'
    cuerpo = <FormaInstagram />
  } else if (sel.tipo === 'texto') {
    titulo = 'Texto: tamaño y ancho'
    cuerpo = <AjustesTexto r={sel.r} />
  } else if (sel.tipo === 'medio') {
    titulo = sel.etiqueta || 'Foto o video'
    cuerpo = <Medio etiqueta="Enlace" valor={getIn(c, sel.r)} onChange={(v) => up(sel.r, v)} aceptar={sel.aceptar} />
  } else if (sel.tipo === 'item') {
    const [nombre, Forma] = FORMAS[sel.forma]
    titulo = nombre
    cuerpo = <Forma it={item} set={(k, v) => up([...sel.r, k], v)} />
  } else if (sel.forma === 'datos') {
    titulo = 'Datos del evento, Instagram y metas'
    cuerpo = <Datos c={c} up={up} />
  } else if (sel.forma === 'comentarios') {
    titulo = 'Comentarios'
    cuerpo = (
      <>
        <Texto etiqueta="Texto del campo de comentario" valor={c.textos.comunidad.placeholder} onChange={(v) => up(['textos', 'comunidad', 'placeholder'], v)} />
        <Comentarios c={c} up={up} />
      </>
    )
  }
  return (
    <aside className="ed-ui adm-inspector" aria-label={`Opciones: ${titulo}`}>
      <header>
        <strong>{titulo}</strong>
        <button type="button" className="adm-icono" onClick={() => setSel(null)} aria-label="Cerrar"><X size={16} /></button>
      </header>
      <div className="adm-cuerpo">{cuerpo}</div>
    </aside>
  )
}
