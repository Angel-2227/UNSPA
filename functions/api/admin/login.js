import { json, iguales, crearSesion, cookieSesion } from '../../_lib/util.js'

// POST /api/admin/login  { usuario, clave }
// Cuentas en la variable ADMIN_USERS (JSON): {"angel":"clave1","dana":"clave2"}
export async function onRequestPost({ request, env }) {
  if (request.headers.get('X-Kroma') !== '1') return json({ error: 'Solicitud no válida' }, 403)
  if (!env.ADMIN_USERS) return json({ error: 'Falta la variable ADMIN_USERS (o falta volver a desplegar)' }, 503)
  if (!env.SESSION_SECRET) return json({ error: 'Falta la variable SESSION_SECRET (o falta volver a desplegar)' }, 503)
  let usuarios = {}
  try { usuarios = JSON.parse(env.ADMIN_USERS) } catch { return json({ error: 'ADMIN_USERS no es JSON válido' }, 503) }

  let cuerpo = {}
  try { cuerpo = await request.json() } catch {}
  const usuario = String(cuerpo.usuario || '').trim().toLowerCase().slice(0, 40)
  const clave = String(cuerpo.clave || '').slice(0, 200)
  const esperada = Object.prototype.hasOwnProperty.call(usuarios, usuario) ? String(usuarios[usuario]) : crypto.randomUUID()
  const ok = (await iguales(clave, esperada)) && Object.prototype.hasOwnProperty.call(usuarios, usuario)
  if (!ok) {
    await new Promise((r) => setTimeout(r, 700))
    return json({ error: 'Usuario o contraseña incorrectos' }, 401)
  }
  const token = await crearSesion(env, usuario)
  return json({ usuario }, 200, { 'Set-Cookie': cookieSesion(token) })
}
