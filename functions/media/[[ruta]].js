// GET /media/<archivo>: sirve lo subido a R2, con soporte de Range (para adelantar videos).
export async function onRequestGet({ request, env, params }) {
  if (!env.MEDIA) return new Response('Sin almacenamiento', { status: 503 })
  const clave = Array.isArray(params.ruta) ? params.ruta.join('/') : params.ruta
  const pedido = request.headers.get('Range')
  const obj = await env.MEDIA.get(clave, pedido ? { range: request.headers } : undefined)
  if (!obj) return new Response('No encontrado', { status: 404 })

  const h = new Headers()
  obj.writeHttpMetadata(h)
  h.set('ETag', obj.httpEtag)
  h.set('Accept-Ranges', 'bytes')
  h.set('Cache-Control', 'public, max-age=31536000, immutable')
  h.set('X-Content-Type-Options', 'nosniff')
  if (pedido && obj.range) {
    const { offset = 0, length = obj.size - offset } = obj.range
    h.set('Content-Range', `bytes ${offset}-${offset + length - 1}/${obj.size}`)
    h.set('Content-Length', String(length))
    return new Response(obj.body, { status: 206, headers: h })
  }
  h.set('Content-Length', String(obj.size))
  return new Response(obj.body, { headers: h })
}
