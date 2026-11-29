import { json, exigir } from '../../_lib/util.js'

// POST /api/admin/restaurar: vuelve a la versión guardada antes de la última.
export async function onRequestPost({ request, env }) {
  const a = await exigir(request, env)
  if (a.error) return a.error
  if (!env.CONTENT) return json({ error: 'Falta el KV «CONTENT» en Cloudflare' }, 503)
  const anterior = await env.CONTENT.get('contenido_anterior')
  if (!anterior) return json({ error: 'No hay una versión anterior' }, 404)
  const actual = await env.CONTENT.get('contenido')
  await env.CONTENT.put('contenido', anterior)
  if (actual) await env.CONTENT.put('contenido_anterior', actual)
  return new Response(anterior, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } })
}
