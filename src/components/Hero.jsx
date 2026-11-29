import { motion, useReducedMotion } from 'framer-motion'
import { useContenido } from '../contenido/ContenidoContext'
import { seguro } from '../contenido/util'
import Foto from './Foto'
import { E } from '../editor/E'
import Marco from '../editor/Marco'
import { EscenaPared, Flor, Asterisco, Garabato, IconoInstagram } from './Decor'

export default function Hero() {
  const { c, editando } = useContenido()
  const t = c.textos.hero
  const T = (k) => ['textos', 'hero', k]
  const reducir = useReducedMotion()
  const contenedor = { hidden: {}, visible: { transition: { staggerChildren: reducir ? 0 : 0.12, delayChildren: 0.1 } } }
  const linea = reducir
    ? { hidden: { y: 0 }, visible: { y: 0 } }
    : { hidden: { y: '110%' }, visible: { y: 0, transition: { duration: 0.75, ease: [0.2, 0.8, 0.2, 1] } } }
  const arco = reducir
    ? { hidden: { opacity: 1 }, visible: { opacity: 1 } }
    : { hidden: { y: 60, opacity: 0 }, visible: { y: 0, opacity: 1, transition: { duration: 0.9, delay: 0.35, ease: [0.2, 0.8, 0.2, 1] } } }

  return (
    <header className="hero" id="inicio">
      <Flor color="#F29BC0" className="deco hero-flor" />
      <Asterisco color="#CA2F79" className="deco hero-asterisco" />
      <div className="hero-bola" aria-hidden="true" />

      <div className="hero-texto">
        <E as="p" className="hero-presenta" r={T('presenta')} />
        <motion.h1 className="hero-titulo" variants={contenedor} initial="hidden" animate="visible">
          {(t.linea1 || editando) && <span className="linea"><motion.span variants={linea}><E r={T('linea1')} /></motion.span></span>}
          {(t.linea2 || editando) && <span className="linea"><motion.span variants={linea}><E r={T('linea2')} /></motion.span></span>}
          <span className="linea linea-script">
            <motion.span variants={linea}><E r={T('linea3')} /> <em className="script"><E r={T('script')} /></em></motion.span>
          </span>
        </motion.h1>
        <E as="p" multi className="hero-sub" r={T('parrafo')} />
        <div className="hero-botones">
          <a className="btn btn-primario" href="#participar"><E r={T('botonPrincipal')} /></a>
          <a className="btn-texto" href={seguro(c.config.instagramUrl)} target="_blank" rel="noopener noreferrer">
            <IconoInstagram size={18} /> <E r={T('botonSecundario')} />
          </a>
        </div>
      </div>

      <motion.div className="hero-visual" variants={arco} initial="hidden" animate="visible">
        <Marco className="hero-arco" r={['config', 'imagenes', 'hero']}>
          <Foto r={['config', 'imagenes', 'hero']} src={c.config.imagenes?.hero} alt="Pared intervenida por la comunidad" className="hero-foto">
            <EscenaPared />
          </Foto>
        </Marco>
        <div className="hero-sello" aria-hidden={editando ? undefined : 'true'}><E r={T('sello')} /></div>
        <Garabato color="#CA2F79" className="deco hero-garabato" />
      </motion.div>
    </header>
  )
}
