import { useLayoutEffect, useRef } from 'react'
import { claveV } from './Marco'
import { useContenido } from '../contenido/ContenidoContext'
import { getIn } from '../contenido/util'

// Texto del contenido. En modo editor se edita directamente sobre la página
// y se guarda al salir del campo; fuera del editor es un texto normal.
export function E({ r, as: Tag = 'span', multi = false, ph = 'Escribe aquí', className, ...resto }) {
  const { c, up, editando, setSel } = useContenido()
  const valor = getIn(c, r)
  const texto = valor == null ? '' : String(valor)
  const suelto = typeof r[r.length - 1] !== 'number'
  const vt = suelto ? getIn(c, claveV(r)) : null
  const ref = useRef(null)
  // «s» es un multiplicador del tamaño original, así sigue siendo responsivo en celular.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return undefined
    const ap = () => { el.style.fontSize = ''; if (vt?.s && vt.s !== 1) el.style.fontSize = `${parseFloat(getComputedStyle(el).fontSize) * vt.s}px` }
    ap()
    window.addEventListener('resize', ap)
    return () => window.removeEventListener('resize', ap)
  }, [vt?.s, texto, editando])
  const { style: estiloProp, ...otros } = resto
  const estiloV = vt ? { ...(vt.w ? { display: 'block', maxWidth: vt.w, width: '100%', ...(vt.a === 'center' ? { marginInline: 'auto' } : vt.a === 'right' ? { marginLeft: 'auto' } : {}) } : {}), ...(vt.a ? { textAlign: vt.a } : {}), ...(vt.col ? { color: vt.col } : {}) } : {}
  resto = otros
  if (!editando) return <Tag ref={ref} className={className} {...resto} style={{ ...estiloProp, ...estiloV }}>{texto}</Tag>

  const guardar = (e) => {
    // textContent: innerText devolvería el MAYÚSCULAS que aplica el CSS en los títulos
    let v = (multi ? e.currentTarget.innerText : e.currentTarget.textContent).replace(/\u00a0/g, ' ')
    v = multi ? v.replace(/\n{3,}/g, '\n\n').trim() : v.replace(/\s*\n\s*/g, ' ').trim()
    if (v !== texto) up(r, v)
  }
  const teclas = (e) => {
    e.stopPropagation()
    if (e.key === 'Escape') { e.currentTarget.textContent = texto; e.currentTarget.blur() }
    else if (e.key === 'Enter' && !multi) { e.preventDefault(); e.currentTarget.blur() }
    else if (e.key === ' ') e.stopPropagation() // evita que un botón padre lo tome como clic
  }
  const pegar = (e) => {
    e.preventDefault()
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'))
  }
  return (
    <Tag
      key={texto}
      ref={ref}
      onFocus={() => suelto && setSel({ tipo: 'texto', r })}
      className={className}
      {...resto}
      data-ed=""
      data-ph={ph}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      role="textbox"
      style={{ ...(multi ? { whiteSpace: 'pre-line' } : {}), ...estiloProp, ...estiloV }}
      onBlur={guardar}
      onKeyDown={teclas}
      onKeyUp={(e) => e.stopPropagation()}
      onPaste={pegar}
    >
      {texto}
    </Tag>
  )
}
