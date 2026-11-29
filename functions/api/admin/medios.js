import { json, exigir } from '../../_lib/util.js'

// GET /api/admin/medios → lista de archivos subidos
export async function onRequestGet({ request, env }) {
  const a = await exigir(request, env)
  if (a.error) return a.error
  if (!env.MEDIA) return json({ error: 'Falta el bucket R2 «MEDIA» en Cloudflare' }, 503)
  const r = await env.MEDIA.list({ limit: 500 })
  const archivos = r.objects
    .map((o) => ({ clave: o.key, url: `/media/${o.key}`, bytes: o.size, fecha: o.uploaded }))
    .sort((x, y) => (x.fecha < y.fecha ? 1 : -1))
  return json({ archivos })
}

// DELETE /api/admin/medios?clave=...
export async function onRequestDelete({ request, env }) {
  const a = await exigir(request, env)
  if (a.error) return a.error
  if (!env.MEDIA) return json({ error: 'Falta el bucket R2 «MEDIA» en Cloudflare' }, 503)
  const clave = new URL(request.url).searchParams.get('clave')
  if (!clave) return json({ error: 'Falta la clave' }, 400)
  await env.MEDIA.delete(clave)
  return json({ ok: true })
}
