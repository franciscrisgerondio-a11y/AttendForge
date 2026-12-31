import React, { useState } from 'react'
const terms = {
  Guide: ['Gabay', 'Guía'],
  'My trackers': ['Mga tracker ko', 'Mis registros'],
  'Shared workspace': ['Pangkatang gawain', 'Espacio compartido'],
  'Create tracker': ['Gumawa ng tracker', 'Crear registro'],
  All: ['Lahat', 'Todos'],
  Owned: ['Akin', 'Propios'],
  Joined: ['Sinalihan', 'Unidos'],
  Owner: ['May-ari', 'Propietario'],
  'Search trackers': ['Maghanap ng tracker', 'Buscar registros'],
  'Local attendance': ['Lokal na talaan', 'Asistencia local'],
  'Install app': ['I-install ang app', 'Instalar aplicación'],
  'Use on this device': ['Gamitin sa device na ito', 'Usar en este dispositivo'],
  'Continue with Google': ['Magpatuloy gamit ang Google', 'Continuar con Google'],
  'Connecting…': ['Kumokonekta…', 'Conectando…'],
  'Updating trackers…': ['Ina-update ang mga tracker…', 'Actualizando registros…'],
  'No matches': ['Walang tugma', 'Sin resultados'],
  'No shared trackers yet': ['Wala pang tracker', 'Aún no hay registros'],
  'Waiting for your trackers': ['Hinihintay ang mga tracker', 'Cargando registros'],
  'Try a different name or filter.': [
    'Subukan ang ibang pangalan o filter.',
    'Prueba otro nombre o filtro.',
  ],
  'Check your connection and refresh.': [
    'Tingnan ang koneksyon at i-refresh.',
    'Comprueba la conexión y vuelve a cargar.',
  ],
  'Create a tracker or open the invitation your organizer sent.': [
    'Gumawa ng tracker o buksan ang imbitasyon ng tagapangasiwa.',
    'Crea un registro o abre la invitación del organizador.',
  ],
  'Optional shortcut for offline work': [
    'Shortcut para magamit kahit offline',
    'Acceso directo para usar sin conexión',
  ],
  'Create, import a CSV or restore a backup on this device': [
    'Gumawa, mag-import ng CSV o magbalik ng backup',
    'Crear, importar CSV o restaurar una copia',
  ],
  'QR ATTENDANCE': ['PAGDALO GAMIT ANG QR', 'ASISTENCIA QR'],
  'One tracker.': ['Isang talaan.', 'Un registro.'],
  'Your whole team.': ['Para sa buong pangkat.', 'Todo tu equipo.'],
  'Sign in to create or join a shared tracker. No installation required.': [
    'Mag-sign in para gumawa o sumali. Walang kailangang i-install.',
    'Inicia sesión para crear o unirte. No necesitas instalar nada.',
  ],
  'Start a roster, scan QR codes and see check-ins from every device. Participants don’t need accounts.':
    [
      'Gumawa ng listahan at mag-scan ng QR. Makikita ang pagdalo sa bawat device. Hindi kailangan ng account para magpakita ng QR.',
      'Crea una lista, escanea códigos QR y consulta la asistencia en cada dispositivo. Mostrar un QR no requiere cuenta.',
    ],
  Overview: ['Pangkalahatan', 'Resumen'],
  Scanner: ['Pag-scan', 'Escáner'],
  Students: ['Mga mag-aaral', 'Estudiantes'],
  Sessions: ['Mga sesyon', 'Sesiones'],
  Reports: ['Mga ulat', 'Informes'],
  Team: ['Pangkat', 'Equipo'],
  Activity: ['Mga gawain', 'Actividad'],
  Health: ['Katayuan', 'Estado'],
  Settings: ['Mga setting', 'Ajustes'],
  'Start camera': ['Buksan ang kamera', 'Abrir cámara'],
  'Stop camera': ['Isara ang kamera', 'Cerrar cámara'],
  'Ready to scan': ['Handa nang mag-scan', 'Listo para escanear'],
  'Opening camera…': ['Binubuksan ang kamera…', 'Abriendo la cámara…'],
  'Scan or paste': ['I-scan o idikit', 'Escanear o pegar'],
  'Record check-out': ['Itala ang paglabas', 'Registrar salida'],
  'Add student': ['Magdagdag ng mag-aaral', 'Agregar estudiante'],
  'Import CSV': ['Mag-angkat ng CSV', 'Importar CSV'],
  'Export CSV': ['I-export ang CSV', 'Exportar CSV'],
  'Print cards': ['I-print ang mga kard', 'Imprimir tarjetas'],
  'Sign out': ['Mag-sign out', 'Cerrar sesión'],
  'Search everything': ['Hanapin', 'Buscar'],
  'Refresh data': ['I-refresh ang datos', 'Actualizar datos'],
  Notifications: ['Mga abiso', 'Notificaciones'],
  Save: ['I-save', 'Guardar'],
  Cancel: ['Kanselahin', 'Cancelar'],
  Offline: ['Walang koneksyon', 'Sin conexión'],
  'Pending sync': ['Naghihintay ng koneksyon', 'Pendiente de sincronizar'],
  Live: ['Nakakonekta', 'En línea'],
  Present: ['Dumalo', 'Presente'],
  Absent: ['Lumiban', 'Ausente'],
  Late: ['Nahuli', 'Tarde'],
  Excused: ['May pahintulot', 'Justificado'],
  Pending: ['Nakabinbin', 'Pendiente'],
}
export function translate(lang, key) {
  return lang === 'en' ? key : terms[key]?.[lang === 'fil' ? 0 : 1] || key
}
export function useLanguage() {
  const [lang, set] = useState(() => {
    try {
      return localStorage.getItem('af.language') || 'en'
    } catch {
      return 'en'
    }
  })
  return [
    (key) => translate(lang, key),
    <Language
      key="lang"
      value={lang}
      update={(v) => {
        set(v)
        try {
          localStorage.setItem('af.language', v)
        } catch {}
      }}
    />,
  ]
}
export function Language({ value, update }) {
  return (
    <select
      style={{ width: 'auto', maxWidth: '100%' }}
      aria-label="Navigation and scanner language"
      value={value}
      onChange={(e) => update(e.target.value)}
    >
      <option value="en">English</option>
      <option value="fil">Filipino</option>
      <option value="es">Español</option>
    </select>
  )
}
