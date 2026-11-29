// Contenido por defecto de toda la página. El panel de admin guarda cambios
// encima de esto (Cloudflare KV); lo que no se edite sigue saliendo de aquí.
import { config } from '../data/config'
import { proximos, realizados } from '../data/eventos'
import { productos } from '../data/productos'
import { videos } from '../data/videos'

export const NOMBRES_SECCION = {
  hero: 'Inicio',
  nosotros: 'Nosotros',
  eventos: 'Eventos',
  videos: 'Videos',
  participar: 'Cómo participar y metas',
  productos: 'Productos',
  comunidad: 'Comunidad',
  cierre: 'Cierre (Instagram)',
}

export const DEFAULTS = {
  secciones: {
    orden: ['hero', 'nosotros', 'eventos', 'videos', 'participar', 'productos', 'comunidad', 'cierre'],
    ocultas: [],
  },
  textos: {
    nav: { cta: 'Sigue a Kroma' },
    hero: {
      presenta: 'Kroma presenta',
      linea1: 'Esta pared',
      linea2: 'también',
      linea3: 'es',
      script: 'tuya',
      parrafo:
        'Una calle cerca de la Javeriana, en Bogotá, para pintar y pegar stickers entre todos. No necesitas experiencia. Los materiales los ponemos nosotros.',
      botonPrincipal: 'Quiero participar',
      botonSecundario: 'Ver en Instagram',
      sello: config.subtitulo,
    },
    nosotros: {
      titulo: 'Hola, somos Kroma.',
      subtitulo: 'Empresa creativa, artística y cultural',
      parrafo:
        'Hacemos campañas y experiencias donde cualquiera puede expresarse. No imponemos una estética: lo que no le parezca «bonito» a todos también cuenta. Esta pared es nuestro proyecto de cierre de año, y Kroma sigue después de él.',
      firma: config.equipo.join(' · '),
      eslogan: config.eslogan,
      lista: ['Campañas creativas', 'Eventos en la calle', 'Co-creación', 'Expresión visual', 'Experiencias culturales'],
    },
    eventos: { titulo: 'Eventos', proximos: 'Próximos', realizados: 'Realizados' },
    videos: { titulo: 'Mira antes de llegar' },
    participar: {
      titulo: 'Cómo participar',
      tituloMetas: 'Metas del evento',
      pasos: [
        { titulo: 'Llega a la calle', detalle: 'Te avisamos el punto exacto por Instagram.' },
        { titulo: 'Elige tu espacio', detalle: 'Una parte de la pared es tuya.' },
        { titulo: 'Crea a tu manera', detalle: 'Sin talleres ni temática obligatoria.' },
        { titulo: 'Materiales incluidos', detalle: 'Kroma pone todo lo que necesitas.' },
        { titulo: 'Sin experiencia', detalle: 'No necesitas saber pintar.' },
        { titulo: 'Pega tu sticker', detalle: 'Deja tu marca en la calle.' },
      ],
    },
    productos: { titulo: 'Productos' },
    comunidad: {
      titulo: 'Comunidad',
      nota: 'Comunidad de ejemplo: usuarios y comentarios ficticios generados con IA.',
      placeholder: '¿Qué vas a dejar en la pared?',
    },
    cierre: {
      linea1: 'Vamos a',
      linea2: 'pintar',
      script: 'algo tuyo!',
      tarjetaTitulo: '¿Lista o listo para dejar tu huella?',
      tarjetaTexto: 'Síguenos en Instagram para ver los videos, enterarte de la fecha y escribirnos.',
      boton: 'Ir a Instagram',
    },
    pie: {
      texto:
        'Kroma es una empresa ficticia creada para Teorías de la Comunicación Visual 1, Diseño Gráfico, Universidad Nacional de Colombia.',
    },
  },
  config: { ...config, imagenes: { hero: null, nosotros: null } },
  eventos: { proximos, realizados },
  productos,
  videos,
  comentarios: { modo: 'ia', lista: [] }, // modo: 'ia' | 'manual' | 'mixto'
  instagram: {
    popup: true,
    nombre: 'Kroma | Empresa creativa',
    bio: '🎨 Esta pared también es tuya\n📍 Cerca de la Javeriana, Bogotá\n¿Listos para co-crear?',
    avatar: null,
    publicaciones: '0',
    seguidores: '0',
    siguiendo: '0',
    posts: [],
    bienvenida: '¡Hola! Soy el asistente de Kroma. Pregúntame lo que quieras sobre «Esta pared también es tuya».',
    sugerencias: ['¿Cuándo es el evento?', '¿Necesito experiencia?', '¿Qué materiales ponen?'],
  },
  ia: { contexto: '' }, // información que la IA usa para responder en el chat de Instagram
  extras: [], // secciones libres creadas desde el panel
}
