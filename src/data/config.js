// Datos generales. Edita aquí sin tocar componentes.
export const config = {
  marca: 'KROMA',
  eslogan: 'Dale espacio a tu idea.',
  campana: 'Esta pared también es tuya',
  subtitulo: 'Ven, crea y deja tu huella.',
  equipo: ['Dana Arias', 'Paula Calderón', 'Juan Rubio'],

  // PENDIENTE: usuario real de Instagram
  instagramUsuario: '@usuario_por_definir',
  instagramUrl: 'https://www.instagram.com/',

  // PENDIENTES del evento (cámbialos cuando los tengan)
  evento: {
    fecha: 'Por definir',
    hora: 'Por definir',
    lugar: 'Calle cerca de la U. Javeriana, Bogotá',
    direccion: 'Cl 42 #7 (por confirmar)',
    duracion: '3 a 5 horas',
  },

  // Fotos reales (opcional). Guárdalas en public/img/ y escribe la ruta, ej: '/img/hero.jpg'
  imagenes: { hero: null, nosotros: null },

  // Metas del evento (se muestran como metas, no como resultados)
  metas: [
    { valor: '15', etiqueta: 'personas para pintar juntas' },
    { valor: '3+', etiqueta: 'grafitis finales, algunos colectivos' },
    { valor: '30', etiqueta: 'stickers pegados en la calle' },
    { valor: '3-5 h', etiqueta: 'de creación en la pared' },
  ],
}
