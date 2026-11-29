import { json, exigir } from '../../_lib/util.js'

// POST /api/admin/guardar  (cuerpo: el contenido completo en JSON)
export async function onRequestPost({ request, env }) {
  const a = await exigir(request, env)
  if (a.error) return a.error
  if (!env.CONTENT) return json({ error: 'Falta el KV «CONTENT» en Cloudflare' }, 503)
  const texto = await request.text()
  if (texto.length > 500_000) return json({ error: 'El contenido es demasiado grande' }, 413)
  let datos
  try { datos = JSON.parse(texto) } catch { return json({ error: 'JSON no válido' }, 400) }
  if (!datos || typeof datos !== 'object' || Array.isArray(datos)) return json({ error: 'Formato no válido' }, 400)
  const previo = await env.CONTENT.get('contenido')
  if (previo) await env.CONTENT.put('contenido_anterior', previo)
  await env.CONTENT.put('contenido', JSON.stringify(datos))
  return json({ ok: true, usuario: a.usuario })
}
