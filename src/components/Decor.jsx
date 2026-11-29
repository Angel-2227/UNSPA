// Formas decorativas y escenas ilustradas (SVG) con la paleta de Kroma.
const MAGENTA = '#CA2F79'
const CIAN = '#2AB0E6'
const LIMA = '#BDD257'
const NEGRO = '#0F0F0F'

const estrella = (cx, cy, R, r, n = 5) =>
  Array.from({ length: n * 2 }, (_, i) => {
    const a = -Math.PI / 2 + (i * Math.PI) / n
    const rad = i % 2 ? r : R
    return `${(cx + rad * Math.cos(a)).toFixed(1)},${(cy + rad * Math.sin(a)).toFixed(1)}`
  }).join(' ')

export function FlorG({ color = MAGENTA, petalos = 8 }) {
  return (
    <g>
      {Array.from({ length: petalos }, (_, i) => (i * 360) / petalos).map((a) => (
        <ellipse key={a} cx="0" cy="-27" rx="11" ry="21" fill={color} transform={`rotate(${a})`} />
      ))}
    </g>
  )
}

export function Flor({ color = MAGENTA, petalos = 8, className }) {
  return (
    <svg viewBox="-50 -50 100 100" className={className} aria-hidden="true" focusable="false">
      <FlorG color={color} petalos={petalos} />
    </svg>
  )
}

export function Asterisco({ color = MAGENTA, className }) {
  return (
    <svg viewBox="-20 -20 40 40" className={className} aria-hidden="true" focusable="false">
      <g stroke={color} strokeWidth="6" strokeLinecap="round">
        {[0, 60, 120].map((a) => (
          <line key={a} x1="0" y1="-16" x2="0" y2="16" transform={`rotate(${a})`} />
        ))}
      </g>
    </svg>
  )
}

export function Garabato({ color = MAGENTA, className }) {
  return (
    <svg viewBox="0 0 120 40" className={className} aria-hidden="true" focusable="false">
      <path d="M4 28 C 20 4, 34 4, 40 22 S 62 38, 74 14 S 100 4, 116 22" fill="none" stroke={color} strokeWidth="5" strokeLinecap="round" />
    </svg>
  )
}

export function IconoInstagram({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

// Trazo "tubo": línea de color con interior del color de fondo (como los trazos del logo).
function Tubo({ d, color, fondo = NEGRO, ancho = 40 }) {
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke={color} strokeWidth={ancho} />
      <path d={d} stroke={fondo} strokeWidth={ancho - 14} />
    </g>
  )
}

function Carita({ cx, cy }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r="30" fill="#fff" stroke={NEGRO} strokeWidth="3" />
      <circle cx={cx - 10} cy={cy - 6} r="3.5" fill={NEGRO} />
      <circle cx={cx + 10} cy={cy - 6} r="3.5" fill={NEGRO} />
      <path d={`M${cx - 12} ${cy + 6} Q${cx} ${cy + 20} ${cx + 12} ${cy + 6}`} fill="none" stroke={NEGRO} strokeWidth="3.5" strokeLinecap="round" />
    </g>
  )
}

// Escena del hero: pared negra con los trazos K, spray y stickers.
export function EscenaPared() {
  return (
    <svg viewBox="0 0 420 540" preserveAspectRatio="xMidYMax slice" className="escena" role="img" aria-label="Ilustración de una pared con grafiti y stickers">
      <defs>
        <pattern id="ladrillo-hero" width="84" height="40" patternUnits="userSpaceOnUse">
          <rect width="84" height="40" fill={NEGRO} />
          <path d="M0 .5H84M0 20.5H84M42 .5V20M0 20V40M84 20V40" stroke="#262626" strokeWidth="2" fill="none" />
        </pattern>
        <filter id="spray-hero"><feGaussianBlur stdDeviation="14" /></filter>
      </defs>
      <rect y="150" width="420" height="390" fill="url(#ladrillo-hero)" />
      <circle cx="150" cy="330" r="90" fill={MAGENTA} opacity=".5" filter="url(#spray-hero)" />
      <circle cx="290" cy="300" r="80" fill={CIAN} opacity=".45" filter="url(#spray-hero)" />
      <Tubo d="M125 235 L125 340 L220 245" color={LIMA} />
      <Tubo d="M125 320 L125 440 M150 365 L230 445" color={MAGENTA} />
      <g stroke={MAGENTA} strokeWidth="7" strokeLinecap="round">
        <path d="M125 462 V492" />
        <path d="M230 466 V506" />
      </g>
      <text x="262" y="500" fontFamily="Yellowtail, cursive" fontSize="64" fill="#fff" transform="rotate(-7 262 500)" textAnchor="middle">tuya</text>
      <g className="sticker" transform="rotate(12 330 190)">
        <circle cx="330" cy="190" r="40" fill={LIMA} stroke="#fff" strokeWidth="6" />
        <polygon points={estrella(330, 190, 22, 9)} fill={NEGRO} />
      </g>
      <g className="sticker" transform="rotate(-10 75 200)">
        <circle cx="75" cy="200" r="36" fill="#fff" />
        <Carita cx={75} cy={200} />
      </g>
      <g className="sticker" transform="rotate(14 350 385)">
        <rect x="318" y="353" width="64" height="64" rx="18" fill={MAGENTA} stroke="#fff" strokeWidth="6" />
        <text x="350" y="398" textAnchor="middle" fontFamily="Montserrat, sans-serif" fontWeight="900" fontSize="38" fill="#fff">K</text>
      </g>
      <g className="sticker" transform="rotate(-8 62 400)">
        <ellipse cx="62" cy="400" rx="40" ry="30" fill={CIAN} stroke="#fff" strokeWidth="6" />
        <path d="M44 400 Q62 380 80 400" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" />
      </g>
      <polygon points={estrella(200, 70, 14, 5, 4)} fill="#fff" />
      <polygon points={estrella(320, 110, 9, 3.5, 4)} fill="#fff" opacity=".8" />
    </svg>
  )
}

// Escena de "Nosotros": trazos K sobre fondo claro y stickers.
export function EscenaStickers() {
  return (
    <svg viewBox="0 0 360 300" preserveAspectRatio="xMidYMid slice" className="escena" role="img" aria-label="Ilustración de trazos y stickers de Kroma">
      <rect width="360" height="300" fill="#F4C7DA" />
      <circle cx="270" cy="70" r="90" fill={CIAN} opacity=".35" />
      <Tubo d="M110 90 L110 170 L180 100" color={LIMA} fondo="#F4C7DA" ancho={34} />
      <Tubo d="M110 160 L110 245 M130 195 L190 250" color={MAGENTA} fondo="#F4C7DA" ancho={34} />
      <g className="sticker" transform="rotate(10 270 190)">
        <circle cx="270" cy="190" r="46" fill={LIMA} stroke="#fff" strokeWidth="6" />
        <polygon points={estrella(270, 190, 26, 11)} fill={NEGRO} />
      </g>
      <g className="sticker" transform="rotate(-12 290 80)">
        <rect x="262" y="52" width="56" height="56" rx="16" fill="#fff" />
        <Carita cx={290} cy={80} />
      </g>
      <g className="sticker" transform="rotate(-6 60 250)">
        <ellipse cx="60" cy="250" rx="38" ry="28" fill={MAGENTA} stroke="#fff" strokeWidth="6" />
      </g>
    </svg>
  )
}

export function CuadernoArte() {
  return (
    <svg viewBox="0 0 300 250" className="escena escena-contain" role="img" aria-label="Cuaderno de espiral con el logo de Kroma">
      <g transform="rotate(-6 150 125)">
        <rect x="55" y="22" width="190" height="210" rx="14" fill="#fff" opacity=".5" transform="translate(8 8)" />
        <rect x="55" y="22" width="190" height="210" rx="14" fill="#8FD4F2" />
        <rect x="76" y="86" width="150" height="62" rx="8" fill="#fff" />
        <image href="/logo.png" x="82" y="94" width="138" height="46" preserveAspectRatio="xMidYMid meet" />
        {Array.from({ length: 10 }, (_, i) => (
          <g key={i}>
            <rect x="47" y={36 + i * 19} width="26" height="7" rx="3.5" fill={NEGRO} />
          </g>
        ))}
      </g>
    </svg>
  )
}

export function PackStickers() {
  return (
    <svg viewBox="0 0 300 250" className="escena escena-contain" role="img" aria-label="Stickers de Kroma">
      <g className="sticker" transform="rotate(-10 100 110)">
        <circle cx="100" cy="110" r="55" fill={LIMA} stroke="#fff" strokeWidth="7" />
        <polygon points={estrella(100, 110, 30, 12)} fill={NEGRO} />
      </g>
      <g className="sticker" transform="rotate(9 205 90)">
        <rect x="165" y="50" width="80" height="80" rx="22" fill={MAGENTA} stroke="#fff" strokeWidth="7" />
        <text x="205" y="108" textAnchor="middle" fontFamily="Montserrat, sans-serif" fontWeight="900" fontSize="52" fill="#fff">K</text>
      </g>
      <g className="sticker" transform="rotate(6 90 190)">
        <ellipse cx="90" cy="192" rx="58" ry="34" fill="#fff" />
        <Carita cx={90} cy={192} />
      </g>
      <g className="sticker" transform="rotate(-8 210 190)">
        <ellipse cx="210" cy="192" rx="50" ry="32" fill={CIAN} stroke="#fff" strokeWidth="7" />
        <path d="M184 192 Q210 166 236 192" fill="none" stroke="#fff" strokeWidth="6" strokeLinecap="round" />
      </g>
    </svg>
  )
}
