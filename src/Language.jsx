import React, { useState } from 'react'
const filipino = {
  'Saving… Hold the next pass': 'Sine-save… Hintayin muna bago i-scan ang susunod',
  'Pending confirmation': 'Naghihintay ng kumpirmasyon',
  Recorded: 'Naitala',
  'Already scanned': 'Na-scan na',
  'Recorded with warning': 'Naitala na may babala',
  Rejected: 'Tinanggihan',
  'Check the record before retrying': 'Suriin ang tala bago subukan ulit',
  'Scanner busy. Hold or rescan the next pass.':
    'Abala ang scanner. Hawakan o i-scan ulit ang susunod na pass.',
  More: 'Higit pa',
  'First check-in': 'Unang pag-check in',
  'Dismiss checklist': 'Itago ang checklist',
  'Add members': 'Magdagdag ng mga miyembro',
  'Open session': 'Magbukas ng sesyon',
  'Start scanning': 'Simulan ang pag-scan',
  'Add a member or import a CSV file.': 'Magdagdag ng miyembro o mag-import ng CSV file.',
  'Open a session for a group with members.': 'Magbukas ng sesyon para sa grupong may mga miyembro.',
  'Scan a member pass to record attendance.': 'I-scan ang pass ng miyembro para maitala ang pagdalo.',
  'Open a session under Sessions.': 'Magbukas ng sesyon sa Mga sesyon.',
  'Ask your coordinator to open a session.': 'Hilingin sa koordinator na magbukas ng sesyon.',
  Complete: 'Tapos',
  'Refresh trackers': 'I-refresh ang mga tracker',
  'Find tracker': 'Maghanap ng tracker',
  'Sort trackers': 'Ayusin ang mga tracker',
  'Grid view': 'Grid',
  'List view': 'Listahan',
  'Recent first': 'Pinakabago muna',
  'Name A–Z': 'Pangalan A–Z',
  'publishing slots used': 'nagamit na puwang',
  tracker: 'tracker',
  trackers: 'mga tracker',
  'Open the invitation link from your organizer to join a tracker.':
    'Buksan ang link ng imbitasyon ng organizer para sumali sa tracker.',
  'This service is full. You can still use local attendance.':
    'Puno na ang serbisyo. Maaari pa ring gumamit ng lokal na pagdalo.',
  'All your publishing slots are in use.': 'Gamit na ang lahat ng puwang mo.',
  'Add members, open a session and scan your first pass.':
    'Magdagdag ng mga miyembro, magbukas ng sesyon at i-scan ang unang pass.',
  'Good morning': 'Magandang umaga',
  'Good afternoon': 'Magandang hapon',
  'Good evening': 'Magandang gabi',
  'Preferred name': 'Gustong pangalan',
  'Profile picture': 'Larawan sa profile',
  'Save preferences': 'I-save ang mga setting',
  'Personalize workspace': 'Iangkop ang workspace',
  'Saved on this device': 'Naka-save sa device na ito',
  'Pin your favorite trackers for quick access.':
    'I-pin ang mga paborito mong tracker para mabilis mabuksan.',
  'Your shared trackers will appear here.': 'Dito lalabas ang mga nakabahaging tracker.',
  'Workspace notifications': 'Mga abiso',
  'No workspace alerts.': 'Walang abiso.',
  'Publishing slots are full.': 'Puno na ang mga puwang para sa pag-publish.',
  'Remove picture': 'Alisin ang larawan',
  'Compact workspace': 'Siksik na ayos',
  'Pause motion': 'Ihinto ang galaw',
  'Play motion': 'Ituloy ang galaw',
  'Previous pin': 'Nakaraan',
  'Next pin': 'Susunod',
  'Pinned trackers': 'Mga naka-pin na tracker',
  'Open pinned tracker': 'Buksan ang naka-pin na tracker',
  'Open tracker': 'Buksan ang tracker',
  'Quick access': 'Mabilisang access',
  Pinned: 'Naka-pin',
  Resume: 'Ituloy',
  Landscape: 'Tanawin',
  Morning: 'Umaga',
  Afternoon: 'Hapon',
  Sunset: 'Dapit-hapon',
  Night: 'Gabi',
  Auto: 'Awtomatiko',

  Members: 'Mga miyembro',
  Records: 'Mga tala',
  'Report tools and layouts': 'Mga tool at ayos ng ulat',
  'Clear activity search': 'Alisin ang paghahanap',
  'Search activity': 'Maghanap ng aktibidad',
  'Pending invitations': 'Mga nakabinbing imbitasyon',
  'Clear staff filters': 'Alisin ang mga filter ng kawani',
  'All roles': 'Lahat ng tungkulin',
  'Filter by role': 'Salain ayon sa tungkulin',
  'Find staff': 'Maghanap ng kawani',
  'Staff access': 'Access ng kawani',
  records: 'tala',
  arrivals: 'dumating',
  Target: 'Layunin',
  'View sessions': 'Tingnan ang mga sesyon',
  'Open scanner': 'Buksan ang scanner',
  'Attendance trend': 'Takbo ng pagdalo',
  'Attendance summary': 'Buod ng pagdalo',
  'On time': 'Nasa oras',
  Attendance: 'Pagdalo',
  'Attendance,': 'Pagdalo,',
  'organized.': 'organisado.',
  'Scan mode': 'Paraan ng pag-scan',
  'Show an ID barcode': 'Ipakita ang barcode ng ID',
  'Barcode image': 'Larawan ng barcode',
  'No barcode found. Use a close, well-lit photo with both ends visible.':
    'Walang nakitang barcode. Kunan nang malapit sa maliwanag na lugar at ipakita ang magkabilang dulo.',
  'Move the card left': 'Iusog ang ID pakaliwa',
  'Move the card right': 'Iusog ang ID pakanan',
  'Move the card up': 'Iusog ang ID pataas',
  'Move the card down': 'Iusog ang ID pababa',
  'Move the card farther away': 'Ilayo nang kaunti ang ID',
  'Barcode cut off. Retake the photo with both ends visible.':
    'Putol ang barcode. Kunan uli nang kita ang magkabilang dulo.',
  'Clear filters': 'Alisin ang mga filter',
  Filters: 'Mga filter',
  Filtered: 'May filter',
  'Hide filters': 'Itago ang mga filter',
  'For ID barcodes, hold the card steady and fill the camera width. Keep both ends visible.':
    'Para sa barcode, ilapit at hawakan nang steady ang ID. Dapat kita ang magkabilang dulo.',
  'QR or barcode image': 'Larawan ng QR o barcode',
  'Show a QR code or ID barcode': 'Ipakita ang QR code o barcode ng ID',
  Guide: 'Gabay',
  'My trackers': 'Mga tracker ko',
  'Shared workspace': 'Pangkatang gawain',
  'Create tracker': 'Gumawa ng tracker',
  All: 'Lahat',
  Owned: 'Akin',
  Joined: 'Sinalihan',
  Owner: 'May-ari',
  'Search trackers': 'Maghanap ng tracker',
  'Local attendance': 'Lokal na talaan',
  'Install app': 'I-install ang app',
  'Use on this device': 'Gamitin sa device na ito',
  'Continue with Google': 'Magpatuloy gamit ang Google',
  'Connecting…': 'Kumokonekta…',
  'Updating trackers…': 'Ina-update ang mga tracker…',
  'No matches': 'Walang tugma',
  'No shared trackers yet': 'Wala pang tracker',
  'Waiting for your trackers': 'Hinihintay ang mga tracker',
  'Try a different name or filter.': 'Subukan ang ibang pangalan o filter.',
  'Check your connection and refresh.': 'Tingnan ang koneksyon at i-refresh.',
  'Create a tracker or open the invitation your organizer sent.':
    'Gumawa ng tracker o buksan ang imbitasyon ng tagapangasiwa.',
  'Optional shortcut for offline work': 'Shortcut para magamit kahit offline',
  'Create, import a CSV or restore a backup on this device':
    'Gumawa, mag-import ng CSV o magbalik ng backup',
  'QR ATTENDANCE': 'PAGDALO GAMIT ANG QR',
  'One tracker.': 'Isang talaan.',
  'Your whole team.': 'Para sa buong pangkat.',
  'Sign in to create or join a shared tracker. No installation required.':
    'Mag-sign in para gumawa o sumali. Walang kailangang i-install.',
  'Start a roster, scan QR codes and see check-ins from every device. Participants don’t need accounts.':
    'Gumawa ng listahan at mag-scan ng QR. Makikita ang pagdalo sa bawat device. Hindi kailangan ng account para magpakita ng QR.',
  Overview: 'Pangkalahatan',
  Scanner: 'Pag-scan',
  Students: 'Mga miyembro',
  Sessions: 'Mga sesyon',
  Reports: 'Mga ulat',
  Team: 'Pangkat',
  Activity: 'Mga gawain',
  Health: 'Katayuan',
  Settings: 'Mga setting',
  'Start camera': 'Buksan ang kamera',
  'Stop camera': 'Isara ang kamera',
  'Ready to scan': 'Handa nang mag-scan',
  'Opening camera…': 'Binubuksan ang kamera…',
  'Scan or paste': 'I-scan o idikit',
  'Record check-out': 'Itala ang paglabas',
  'Add member': 'Magdagdag ng miyembro',
  'Import CSV': 'Mag-angkat ng CSV',
  'Export CSV': 'I-export ang CSV',
  'Print cards': 'I-print ang mga kard',
  'Sign out': 'Mag-sign out',
  'Search everything': 'Hanapin',
  'Refresh data': 'I-refresh ang datos',
  Notifications: 'Mga abiso',
  Save: 'I-save',
  Cancel: 'Kanselahin',
  Offline: 'Walang koneksyon',
  'Pending sync': 'Naghihintay ng koneksyon',
  Live: 'Nakakonekta',
  Present: 'Dumalo',
  Absent: 'Lumiban',
  Late: 'Nahuli',
  Excused: 'May pahintulot',
  Pending: 'Nakabinbin',
}
export function translate(lang, key) {
  return lang === 'fil' && Object.hasOwn(filipino, key)
    ? filipino[key]
    : key === 'Students'
      ? 'Members'
      : key
}
export function useLanguage() {
  const [lang, set] = useState(() => {
    try {
      return localStorage.getItem('af.language') === 'fil' ? 'fil' : 'en'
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
    </select>
  )
}
