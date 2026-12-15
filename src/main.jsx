import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './styles.css';
import './tasks.css';
import './extra.css';
import './cronogramas.css';
import './double.css';
import './responsive.css';
import './design.css'; // capa final de diseño: layout, iconos, componentes (mantiene tipografía y paleta)
import './grades-fix.css'; // cortes de notas: nombre legible en PC y celular
import './rooms.css'; // salón/edificio y aviso de próxima clase
import './schedule-view.css'; // horario con clases a la hora exacta (12:30 se ve a las 12:30)
import './library.css'; // biblioteca de trabajos (Drive)

document.documentElement.setAttribute('data-theme', localStorage.getItem('theme') || 'light');
createRoot(document.getElementById('root')).render(<App />);

// Este archivo reemplaza al service-worker viejo (mismo path) y limpia sus cachés
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register('/service-worker.js').catch(console.error));
}
