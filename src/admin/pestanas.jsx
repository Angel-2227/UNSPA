import { useEffect, useState } from 'react'
import { Copy, Trash2, ArrowUp, ArrowDown, Plus } from 'lucide-react'
import { NOMBRES_SECCION } from '../contenido/defaults'
import { esVideo } from '../contenido/util'
import { api } from './api'
import { Texto, Selector, Casilla, Medio, Lista } from './campos'

export const uid = () => Math.random().toString(36).slice(2, 8)
export const COLORES = [['magenta', 'Magenta'], ['cian', 'Cian'], ['lima', 'Verde lima']]
export const FONDOS = [['papel', 'Crema'], ['magenta', 'Magenta'], ['cian', 'Cian'], ['lima', 'Verde lima']]

export const ESQUEMA = [
  ['Navegación', 'nav', [['cta', 'Botón de Instagram']]],
  ['Inicio', 'hero', [
    ['presenta', 'Texto pequeño de arriba'], ['linea1', 'Título, línea 1'], ['linea2', 'Título, línea 2'],
    ['linea3', 'Título, línea 3'], ['script', 'Palabra manuscrita'],
    ['parrafo', 'Párrafo', 'area'], ['botonPrincipal', 'Botón principal'], ['botonSecundario', 'Enlace a Instagram'], ['sello', 'Texto del sello redondo'],
  ]],
  ['Nosotros', 'nosotros', [
    ['titulo', 'Título'], ['subtitulo', 'Subtítulo'], ['parrafo', 'Párrafo', 'area'], ['firma', 'Firma (nombres del equipo)'],
    ['eslogan', 'Eslogan'], ['lista', 'Lista de lo que hacemos (una por línea)', 'lineas'],
  ]],
  ['Eventos', 'eventos', [['titulo', 'Título'], ['proximos', 'Pestaña «Próximos»'], ['realizados', 'Pestaña «Realizados»']]],
  ['Videos', 'videos', [['titulo', 'Título']]],
  ['Cómo participar', 'participar', [['titulo', 'Título'], ['tituloMetas', 'Título de las metas']], 'pasos'],
  ['Productos', 'productos', [['titulo', 'Título']]],
  ['Comunidad', 'comunidad', [['titulo', 'Título'], ['placeholder', 'Texto del campo de comentario'], ['nota', 'Nota al pie (déjala vacía para ocultarla)', 'area']]],
  ['Cierre', 'cierre', [
    ['linea1', 'Título, línea 1'], ['linea2', 'Título, línea 2'], ['script', 'Palabra manuscrita'],
    ['tarjetaTitulo', 'Título de la tarjeta'], ['tarjetaTexto', 'Texto de la tarjeta', 'area'], ['boton', 'Texto del botón'],
  ]],
  ['Pie de página', 'pie', [['texto', 'Texto', 'area']]],
]

export const TABS = [
  ['secciones', 'Secciones'], ['textos', 'Textos'], ['eventos', 'Eventos'], ['productos', 'Productos'], ['videos', 'Videos'],
  ['apartados', 'Fotos y video de apartados'], ['comentarios', 'Comentarios'], ['datos', 'Datos y metas'], ['medios', 'Archivos subidos'],
]

export function Secciones({ c, up }) {
  const { orden, ocultas } = c.secciones
  const nombre = (k) => (k.startsWith('extra:') ? `Sección libre: ${c.extras.find((x) => `extra:${x.id}` === k)?.titulo || '(sin título)'}` : NOMBRES_SECCION[k] || k)
  const mover = (i, d) => {
    const j = i + d
    if (j < 0 || j >= orden.length) return
    const n = [...orden]
    ;[n[i], n[j]] = [n[j], n[i]]
    up(['secciones', 'orden'], n)
  }
  const alternar = (k) => up(['secciones', 'ocultas'], ocultas.includes(k) ? ocultas.filter((x) => x !== k) : [...ocultas, k])
  const agregar = () => {
    const id = uid()
    up(['extras'], [...c.extras, { id, titulo: 'Nueva sección', texto: '', media: null, botonTexto: '', botonUrl: '', fondo: 'papel' }])
    up(['secciones', 'orden'], [...orden, `extra:${id}`])
  }
  const borrar = (id) => {
    if (!window.confirm('¿Eliminar esta sección libre?')) return
    up(['extras'], c.extras.filter((x) => x.id !== id))
    up(['secciones', 'orden'], orden.filter((k) => k !== `extra:${id}`))
    up(['secciones', 'ocultas'], ocultas.filter((k) => k !== `extra:${id}`))
  }
  const setExtra = (id, k, v) => up(['extras'], c.extras.map((x) => (x.id === id ? { ...x, [k]: v } : x)))
  return (
    <>
      <p className="adm-ayuda">Ordena las secciones, ocúltalas o añade secciones libres con tu propio texto, imagen o video.</p>
      <ul className="adm-orden">
        {orden.map((k, i) => (
          <li key={k}>
            <Casilla etiqueta={nombre(k)} valor={!ocultas.includes(k)} onChange={() => alternar(k)} />
            <div className="adm-fila">
              <button type="button" className="adm-icono" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir"><ArrowUp size={16} /></button>
              <button type="button" className="adm-icono" onClick={() => mover(i, 1)} disabled={i === orden.length - 1} aria-label="Bajar"><ArrowDown size={16} /></button>
            </div>
          </li>
        ))}
      </ul>
      <h3>Secciones libres</h3>
      {c.extras.map((x) => (
        <div className="adm-item" key={x.id}>
          <header><strong>{x.titulo || '(sin título)'}</strong>
            <button type="button" className="adm-icono adm-peligro" onClick={() => borrar(x.id)} aria-label="Eliminar sección"><Trash2 size={16} /></button>
          </header>
          <div className="adm-cuerpo">
            <Texto etiqueta="Título" valor={x.titulo} onChange={(v) => setExtra(x.id, 'titulo', v)} />
            <Texto etiqueta="Texto" area valor={x.texto} onChange={(v) => setExtra(x.id, 'texto', v)} />
            <Medio etiqueta="Imagen o video" valor={x.media} onChange={(v) => setExtra(x.id, 'media', v)} />
            <Texto etiqueta="Texto del botón (opcional)" valor={x.botonTexto} onChange={(v) => setExtra(x.id, 'botonTexto', v)} />
            <Texto etiqueta="Enlace del botón" valor={x.botonUrl} onChange={(v) => setExtra(x.id, 'botonUrl', v)} placeholder="https://…" />
            <Selector etiqueta="Color de fondo" valor={x.fondo} onChange={(v) => setExtra(x.id, 'fondo', v)} opciones={FONDOS} />
          </div>
        </div>
      ))}
      <button type="button" className="adm-btn" onClick={agregar}><Plus size={16} /> Añadir sección libre</button>
    </>
  )
}

export function Textos({ c, up }) {
  return (
    <>
      {ESQUEMA.map(([titulo, clave, campos, extra]) => (
        <details className="adm-acordeon" key={clave}>
          <summary>{titulo}</summary>
          <div className="adm-cuerpo">
            {campos.map(([k, et, tipo]) =>
              tipo === 'lineas' ? (
                <Texto key={k} etiqueta={et} area valor={(c.textos[clave][k] || []).join('\n')} onChange={(v) => up(['textos', clave, k], v.split('\n'))} />
              ) : (
                <Texto key={k} etiqueta={et} area={tipo === 'area'} valor={c.textos[clave][k]} onChange={(v) => up(['textos', clave, k], v)} />
              )
            )}
            {extra === 'pasos' && (
              <>
                <h4>Pasos para participar</h4>
                <Lista items={c.textos.participar.pasos} onChange={(v) => up(['textos', 'participar', 'pasos'], v)} nuevo={() => ({ titulo: 'Nuevo paso', detalle: '' })} titulo={(p) => p.titulo || '(sin título)'} agregar="Añadir paso">
                  {(p, set) => (<><Texto etiqueta="Título" valor={p.titulo} onChange={(v) => set('titulo', v)} /><Texto etiqueta="Detalle" valor={p.detalle} onChange={(v) => set('detalle', v)} /></>)}
                </Lista>
              </>
            )}
          </div>
        </details>
      ))}
    </>
  )
}

export function EventosTab({ c, up }) {
  const lista = (clave, titulo, destacable) => (
    <>
      <h3>{titulo}</h3>
      <Lista
        items={c.eventos[clave]}
        onChange={(v) => up(['eventos', clave], v)}
        nuevo={() => ({ id: uid(), categoria: '', titulo: 'Nuevo evento', subtitulo: '', fecha: 'Por definir', color: 'magenta', imagen: null, destacado: false, enlace: '' })}
        titulo={(e) => e.titulo || '(sin título)'}
        agregar="Añadir evento"
      >
        {(e, set) => (
          <>
            <Texto etiqueta="Título" valor={e.titulo} onChange={(v) => set('titulo', v)} />
            <Texto etiqueta="Categoría (texto pequeño arriba)" valor={e.categoria} onChange={(v) => set('categoria', v)} />
            <Texto etiqueta="Descripción corta" valor={e.subtitulo} onChange={(v) => set('subtitulo', v)} />
            <Texto etiqueta="Fecha" valor={e.fecha} onChange={(v) => set('fecha', v)} />
            <Selector etiqueta="Color de la tarjeta" valor={e.color} onChange={(v) => set('color', v)} opciones={COLORES} />
            <Medio etiqueta="Foto o video de portada" valor={e.imagen} onChange={(v) => set('imagen', v)} />
            <Texto etiqueta="Enlace de la flecha (opcional)" valor={e.enlace} onChange={(v) => set('enlace', v)} placeholder="https://… (si lo dejas vacío usa Instagram o «Cómo participar»)" />
            {destacable && <Casilla etiqueta="Tarjeta grande (destacado)" valor={e.destacado} onChange={(v) => set('destacado', v)} />}
          </>
        )}
      </Lista>
    </>
  )
  return <>{lista('proximos', 'Próximos', true)}{lista('realizados', 'Realizados', false)}</>
}

export function ProductosTab({ c, up }) {
  return (
    <Lista items={c.productos} onChange={(v) => up(['productos'], v)} nuevo={() => ({ id: uid(), nombre: 'Nuevo producto', detalle: '', tipo: 'otro', imagen: null })} titulo={(p) => p.nombre || '(sin nombre)'} agregar="Añadir producto">
      {(p, set) => (
        <>
          <Texto etiqueta="Nombre" valor={p.nombre} onChange={(v) => set('nombre', v)} />
          <Texto etiqueta="Descripción" valor={p.detalle} onChange={(v) => set('detalle', v)} />
          <Medio etiqueta="Foto del producto" valor={p.imagen} onChange={(v) => set('imagen', v)} aceptar="image/*" ayuda="Sin foto se muestra un dibujo." />
          <Selector etiqueta="Dibujo si no hay foto" valor={p.tipo} onChange={(v) => set('tipo', v)} opciones={[['cuaderno', 'Cuaderno'], ['stickers', 'Stickers'], ['otro', 'Stickers (genérico)']]} />
        </>
      )}
    </Lista>
  )
}

export function VideosTab({ c, up }) {
  return (
    <>
      <p className="adm-ayuda">Estos videos salen en el apartado «{c.textos.videos.titulo}». Para poner un video en otro apartado (inicio, nosotros, un evento, un producto o una sección libre) usa «Fotos y video de apartados» o el campo de imagen de ese elemento: también acepta video de Drive.</p>
      <Lista items={c.videos} onChange={(v) => up(['videos'], v)} nuevo={() => ({ id: uid(), titulo: 'Nuevo video', detalle: '', tipo: 'drive', src: null, poster: null, color: 'magenta' })} titulo={(v) => v.titulo || '(sin título)'} agregar="Añadir video">
        {(v, set) => (
          <>
            <Texto etiqueta="Título" valor={v.titulo} onChange={(x) => set('titulo', x)} />
            <Texto etiqueta="Descripción" valor={v.detalle} onChange={(x) => set('detalle', x)} />
            <Selector etiqueta="Color de fondo" valor={v.color} onChange={(x) => set('color', x)} opciones={COLORES} />
            <Selector etiqueta="Dónde está el video" valor={v.tipo || 'drive'} onChange={(x) => set('tipo', x)} opciones={[['drive', 'Google Drive (enlace)'], ['youtube', 'YouTube (enlace o id)'], ['mp4', 'Enlace directo a un MP4']]} />
            {(v.tipo || 'drive') === 'drive' && (
              <Texto etiqueta="Enlace de Google Drive" valor={v.src} onChange={(x) => set('src', x)} placeholder="https://drive.google.com/file/d/…/view" ayuda="En Drive: Compartir → Acceso general → «Cualquier persona con el enlace» (Lector)." />
            )}
            {v.tipo === 'youtube' && <Texto etiqueta="Enlace o id de YouTube" valor={v.src} onChange={(x) => set('src', x)} placeholder="https://youtu.be/…" />}
            {v.tipo === 'mp4' && (
              <>
                <Medio etiqueta="Video (enlace https o subida)" valor={v.src} onChange={(x) => set('src', x)} aceptar="video/*" ayuda="Debe ser un enlace directo a un archivo de video." />
                <Medio etiqueta="Imagen de portada (opcional)" valor={v.poster} onChange={(x) => set('poster', x)} aceptar="image/*" />
              </>
            )}
          </>
        )}
      </Lista>
    </>
  )
}

export function Apartados({ c, up }) {
  return (
    <>
      <p className="adm-ayuda">Reemplazan los dibujos. Pega un enlace de Google Drive (imagen o video). Los videos de Drive se muestran con su propio reproductor.</p>
      <Medio etiqueta="Inicio (dentro del arco)" valor={c.config.imagenes?.hero} onChange={(v) => up(['config', 'imagenes', 'hero'], v)} />
      <Medio etiqueta="Nosotros (foto de la tarjeta)" valor={c.config.imagenes?.nosotros} onChange={(v) => up(['config', 'imagenes', 'nosotros'], v)} />
    </>
  )
}

export function Comentarios({ c, up }) {
  const m = c.comentarios
  return (
    <>
      <Selector etiqueta="De dónde salen los comentarios" valor={m.modo} onChange={(v) => up(['comentarios', 'modo'], v)} opciones={[['ia', 'Solo generados con IA'], ['manual', 'Solo los que escribo aquí'], ['mixto', 'Los míos primero y luego IA']]} />
      <h3>Comentarios escritos por ti</h3>
      <Lista items={m.lista} onChange={(v) => up(['comentarios', 'lista'], v)} nuevo={() => ({ id: uid(), usuario: 'usuario', texto: '' })} titulo={(x) => `@${x.usuario}`} agregar="Añadir comentario">
        {(x, set) => (<><Texto etiqueta="Usuario (sin @)" valor={x.usuario} onChange={(v) => set('usuario', v.replace(/[^a-zA-Z0-9._]/g, ''))} /><Texto etiqueta="Comentario" area valor={x.texto} onChange={(v) => set('texto', v.slice(0, 160))} /></>)}
      </Lista>
    </>
  )
}

export function Datos({ c, up }) {
  const e = c.config.evento
  return (
    <>
      <h3>Instagram</h3>
      <Texto etiqueta="Enlace de Instagram" valor={c.config.instagramUrl} onChange={(v) => up(['config', 'instagramUrl'], v)} placeholder="https://www.instagram.com/tu_usuario" />
      <Texto etiqueta="Usuario que se muestra" valor={c.config.instagramUsuario} onChange={(v) => up(['config', 'instagramUsuario'], v)} placeholder="@tu_usuario" />
      <h3>Evento</h3>
      {[['fecha', 'Fecha'], ['hora', 'Hora'], ['lugar', 'Lugar'], ['direccion', 'Dirección'], ['duracion', 'Duración']].map(([k, et]) => (
        <Texto key={k} etiqueta={et} valor={e[k]} onChange={(v) => up(['config', 'evento', k], v)} />
      ))}
      <h3>Metas</h3>
      <Lista items={c.config.metas} onChange={(v) => up(['config', 'metas'], v)} nuevo={() => ({ valor: '0', etiqueta: '' })} titulo={(m) => `${m.valor} ${m.etiqueta}`} agregar="Añadir meta">
        {(m, set) => (<><Texto etiqueta="Número" valor={m.valor} onChange={(v) => set('valor', v)} /><Texto etiqueta="Descripción" valor={m.etiqueta} onChange={(v) => set('etiqueta', v)} /></>)}
      </Lista>
    </>
  )
}

export function Medios() {
  const [archivos, setArchivos] = useState(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const cargar = () => api('/api/admin/medios').then((d) => setArchivos(d.archivos)).catch((e) => setError(e.message))
  useEffect(() => { cargar() }, [])
  const copiar = async (u) => {
    try { await navigator.clipboard.writeText(u); setAviso('Enlace copiado') } catch { setAviso(u) }
  }
  const borrar = async (k) => {
    if (!window.confirm('¿Eliminar este archivo? Si la página lo usa, dejará de verse.')) return
    try { await api(`/api/admin/medios?clave=${encodeURIComponent(k)}`, { metodo: 'DELETE' }); cargar() } catch (e) { setError(e.message) }
  }
  if (error) return <p className="adm-error" role="alert">{error}</p>
  if (!archivos) return <p>Cargando…</p>
  return (
    <>
      <p className="adm-ayuda">Todo lo que has subido. Copia el enlace para usarlo en cualquier campo de imagen o video. {aviso}</p>
      <ul className="adm-medios">
        {archivos.map((a) => (
          <li key={a.clave}>
            <div className="adm-miniatura">{esVideo(a.url) ? <video src={a.url} muted playsInline preload="metadata" /> : <img src={a.url} alt="" />}</div>
            <div><strong>{a.clave}</strong><small>{(a.bytes / 1048576).toFixed(1)} MB</small></div>
            <div className="adm-fila">
              <button type="button" className="adm-icono" onClick={() => copiar(a.url)} aria-label="Copiar enlace"><Copy size={16} /></button>
              <button type="button" className="adm-icono adm-peligro" onClick={() => borrar(a.clave)} aria-label="Eliminar archivo"><Trash2 size={16} /></button>
            </div>
          </li>
        ))}
        {!archivos.length && <li>Aún no hay archivos.</li>}
      </ul>
    </>
  )
}

