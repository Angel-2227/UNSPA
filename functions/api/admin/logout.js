import { json, cookieSesion } from '../../_lib/util.js'

export async function onRequestPost() {
  return json({ ok: true }, 200, { 'Set-Cookie': cookieSesion('', 0) })
}
