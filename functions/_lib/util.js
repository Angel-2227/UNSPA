// Utilidades compartidas por las Pages Functions (sesión, respuestas, comparaciones seguras).
const enc = new TextEncoder()

export const json = (datos, status = 200, extra = {}) =>
  new Response(JSON.stringify(datos), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  })

const b64u = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const deB64u = (s) => atob(s.replace(/-/g, '+').replace(/_/g, '/'))

async function firmar(secreto, datos) {
  const k = await crypto.subtle.importKey('raw', enc.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return b64u(await crypto.subtle.sign('HMAC', k, enc.encode(datos)))
}

// Comparación en tiempo constante (compara los hashes SHA-256 de ambos textos).
export async function iguales(a, b) {
  const [x, y] = await Promise.all(
    [a, b].map(async (s) => new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(String(s)))))
  )
  let d = 0
  for (let i = 0; i < 32; i++) d |= x[i] ^ y[i]
  return d === 0
}

export const DURACION = 60 * 60 * 12 // 12 horas

export async function crearSesion(env, usuario) {
  const carga = b64u(enc.encode(JSON.stringify({ u: usuario, e: Math.floor(Date.now() / 1000) + DURACION })))
  const firma = await firmar(env.SESSION_SECRET, carga)
  return `${carga}.${firma}`
}

export const cookieSesion = (token, maxAge = DURACION) =>
  `kroma_sesion=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${maxAge}`

async function usuarioDe(request, env) {
  if (!env.SESSION_SECRET) return null
  const m = (request.headers.get('Cookie') || '').match(/(?:^|;\s*)kroma_sesion=([^;]+)/)
  if (!m) return null
  const [carga, firma] = m[1].split('.')
  if (!carga || !firma) return null
  if (!(await iguales(firma, await firmar(env.SESSION_SECRET, carga)))) return null
  try {
    const { u, e } = JSON.parse(deB64u(carga))
    return e > Date.now() / 1000 ? u : null
  } catch {
    return null
  }
}

// Devuelve { usuario } si la sesión es válida, o una Response de error.
export async function exigir(request, env) {
  const usuario = await usuarioDe(request, env)
  if (!usuario) return { error: json({ error: 'No autorizado' }, 401) }
  if (request.method !== 'GET' && request.headers.get('X-Kroma') !== '1') {
    return { error: json({ error: 'Solicitud no válida' }, 403) }
  }
  return { usuario }
}

export { usuarioDe }
