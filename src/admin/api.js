export async function api(ruta, { metodo = 'GET', cuerpo } = {}) {
  const r = await fetch(ruta, {
    method: metodo,
    credentials: 'same-origin',
    headers: { 'X-Kroma': '1', ...(cuerpo !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined,
  })
  let d = null
  try { d = await r.json() } catch {}
  if (!r.ok) throw new Error(d?.error || `Error ${r.status}`)
  return d
}

// Sube un archivo a R2 con barra de progreso. Devuelve { url, ... }.
export function subir(archivo, alProgreso) {
  return new Promise((resolver, rechazar) => {
    const x = new XMLHttpRequest()
    x.open('POST', `/api/admin/subir?nombre=${encodeURIComponent(archivo.name)}`)
    x.setRequestHeader('Content-Type', archivo.type || 'application/octet-stream')
    x.setRequestHeader('X-Kroma', '1')
    x.upload.onprogress = (e) => e.lengthComputable && alProgreso?.(Math.round((e.loaded / e.total) * 100))
    x.onload = () => {
      let d = null
      try { d = JSON.parse(x.responseText) } catch {}
      if (x.status >= 200 && x.status < 300 && d?.url) resolver(d)
      else rechazar(new Error(d?.error || `Error ${x.status} al subir`))
    }
    x.onerror = () => rechazar(new Error('Sin conexión al subir'))
    x.send(archivo)
  })
}
