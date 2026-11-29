// GET /api/contenido: contenido público editado desde el panel (si existe).
export async function onRequestGet({ env }) {
  let texto = '{}'
  try {
    texto = (env.CONTENT && (await env.CONTENT.get('contenido', { cacheTtl: 30 }))) || '{}'
  } catch {}
  return new Response(texto, {
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  })
}
