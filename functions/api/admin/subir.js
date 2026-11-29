import { json, exigir } from '../../_lib/util.js'

const TIPOS = {
  'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov',
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg',
}
const MAX = 95 * 1024 * 1024 // Pages Functions admite cuerpos de hasta 100 MB

// POST /api/admin/subir?nombre=foto.jpg  (cuerpo: el archivo)
export async function onRequestPost({ request, env }) {
  const a = await exigir(request, env)
  if (a.error) return a.error
  if (!env.MEDIA) return json({ error: 'Falta el bucket R2 «MEDIA» en Cloudflare' }, 503)
  const tipo = (request.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase()
  const ext = TIPOS[tipo]
  if (!ext) return json({ error: 'Tipo de archivo no permitido (usa MP4, WebM, MOV, JPG, PNG, WebP, GIF o SVG)' }, 415)
  const largo = Number(request.headers.get('Content-Length') || 0)
  if (!largo) return json({ error: 'No se pudo leer el tamaño del archivo' }, 411)
  if (largo > MAX) return json({ error: 'El archivo pesa más de 95 MB. Comprímelo o súbelo a YouTube.' }, 413)

  const nombre = (new URL(request.url).searchParams.get('nombre') || 'archivo').replace(/\.[^.]+$/, '')
  const limpio = nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'archivo'
  const clave = `${Date.now()}-${limpio}.${ext}`
  await env.MEDIA.put(clave, request.body, { httpMetadata: { contentType: tipo } })
  return json({ url: `/media/${clave}`, clave, tipo, bytes: largo })
}
