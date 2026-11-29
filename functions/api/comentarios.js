// Cloudflare Pages Function: GET /api/comentarios
// Genera comentarios de usuarios ficticios con Groq. La llave vive en las
// variables de entorno de Cloudflare (GROQ_API_KEY), nunca en el navegador.
// Modelo: llama-3.1-8b-instant ya fue retirado (16-ago-2026). Se usa
// openai/gpt-oss-20b; puedes cambiarlo con la variable GROQ_MODEL.

const JSON_HEADERS = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'public, max-age=120',
}

const PROMPT = `Genera 6 comentarios cortos de usuarios ficticios de Instagram sobre «Esta pared también es tuya», un evento comunitario de grafitis y stickers en una calle cerca de la Universidad Javeriana, en Bogotá, organizado por la empresa creativa Kroma. No se necesita experiencia, los materiales los pone Kroma y la fecha aún no está definida.
Reglas: español colombiano natural y cercano, máximo 140 caracteres por comentario, tono curioso o emocionado, algunos con una pregunta. Sin insultos, sin política, sin nombres de personas reales, sin hashtags largos. Usuarios con formato de handle de Instagram (minúsculas, puntos o guiones bajos).
Responde SOLO con JSON válido: {"comentarios":[{"usuario":"...","texto":"..."}]}`

function extraerJson(texto) {
  try { return JSON.parse(texto) } catch {}
  const m = texto.match(/\{[\s\S]*\}/)
  if (m) { try { return JSON.parse(m[0]) } catch {} }
  return null
}

export async function onRequestGet({ env }) {
  if (!env.GROQ_API_KEY) {
    return new Response(JSON.stringify({ error: 'Falta GROQ_API_KEY' }), { status: 503, headers: JSON_HEADERS })
  }
  try {
    const r = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: JSON.stringify({
        model: env.GROQ_MODEL || 'openai/gpt-oss-20b',
        messages: [
          { role: 'system', content: 'Eres un generador de comentarios ficticios. Respondes solo con JSON.' },
          { role: 'user', content: PROMPT },
        ],
        temperature: 1,
        max_completion_tokens: 1500,
        reasoning_effort: 'low',
        response_format: { type: 'json_object' },
      }),
    })
    if (!r.ok) throw new Error(`Groq ${r.status}`)
    const data = await r.json()
    const parsed = extraerJson(data.choices?.[0]?.message?.content || '')
    const lista = (parsed?.comentarios || [])
      .filter((c) => c && typeof c.usuario === 'string' && typeof c.texto === 'string')
      .slice(0, 8)
      .map((c) => ({
        usuario: c.usuario.replace(/[^a-z0-9._]/gi, '').toLowerCase().slice(0, 24) || 'usuario',
        texto: c.texto.slice(0, 160),
      }))
    if (!lista.length) throw new Error('Respuesta vacía')
    return new Response(JSON.stringify({ comentarios: lista }), { headers: JSON_HEADERS })
  } catch (e) {
    return new Response(JSON.stringify({ error: String(e.message || e) }), { status: 502, headers: JSON_HEADERS })
  }
}
