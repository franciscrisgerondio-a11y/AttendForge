import React from 'react'
import { createRoot } from 'react-dom/client'
import { flushSync } from 'react-dom'
import { get, set } from 'idb-keyval'
import { snapshots, readCopy } from '../src/scheduled.jsx'
const expect = (x, m) => {
  if (!x) throw Error(m || 'assertion failed')
}
const rejects = async (fn) => {
  let failed = false
  try {
    await fn()
  } catch {
    failed = true
  }
  expect(failed, 'must reject')
}
const root = createRoot(document.getElementById('root'))
const render = (element) => flushSync(() => root.render(element))
export async function backups() {
  const k = 'demo'
  await set(k, { hours: 6, items: [] })
  let calls = 0
  const fetchData = async () => ({ students: ['Confidential'], i: ++calls })
  await snapshots(k, fetchData)
  await snapshots(k, fetchData)
  expect(calls === 1)
  for (let i = 1; i <= 6; i++) await snapshots(k, fetchData, Date.now() + i * 7 * 3600000)
  const v = await get(k)
  expect(!v.secret.extractable && v.items.length === 5 && calls === 7)
  expect((await readCopy(k, v.items[0])).i === 7)
  v.items[0].iv[1] ^= 1
  await rejects(() => readCopy(k, v.items[0]))
  await rejects(() =>
    snapshots(
      k,
      async () => {
        throw Error('offline')
      },
      Date.now(),
      true,
    ),
  )
  expect((await get(k)).items.length === 5)
}
import { review } from '../src/duplicates.jsx'
export function duplicates() {
  expect(
    review(
      [
        { name: 'Lía Cruz', active: 1 },
        { name: 'LIA-Cruz', active: 1 },
        { name: 'Lia Cruz', active: 0 },
      ],
      [],
    ).length === 1,
  )
  expect(
    review(
      [],
      ['a', 'b'].map((sid) => ({ arrival: '10:00', sid, student: 'id', day: 'now' })),
    ).length === 1,
  )
}
import { Guide as WGuide } from '../src/Guide.jsx'
export async function Guide() {
  let page
  render(<WGuide nav={['Scanner', 'Overview']} identity="x" go={(v) => (page = v)} />)
  const click = () => flushSync(() => document.querySelector('#root button:last-child').click())
  click()
  expect(page === 'Overview')
  click()
  expect(page === 'Scanner' && !document.body.innerText.includes('Settings'))
  click()
  expect(localStorage.getItem('tour:x') === 'done')
}
import { Finder as WFinder } from '../src/Finder.jsx'
export async function Finder() {
  let dest
  render(
    <WFinder
      nav={['Students']}
      students={[{ name: 'Ana', id: '123' }]}
      sessions={[{ name: 'Private' }]}
      go={(p, v) => (dest = v)}
    />,
  )
  flushSync(() => document.querySelector('#root button').click())
  expect(!document.body.innerText.includes('Private'))
  flushSync(() => [...document.querySelectorAll('button')].at(-1).click())
  expect(dest === '123')
}
import { RefreshNotice as WRefreshNotice } from '../src/RefreshNotice.jsx'
export async function RefreshNotice() {
  const service = Object.assign(new EventTarget(), { controller: {} })
  render(<WRefreshNotice blocked service={service} />)
  flushSync(() => service.dispatchEvent(new Event('controllerchange')))
  expect(document.body.innerText.includes('Update installed') && !document.querySelector('button'))
  render(<WRefreshNotice service={service} />)
  expect(document.querySelector('button'))
}
import { SchoolID as WSchoolID } from '../src/SchoolID.jsx'
export async function SchoolID() {
  let v
  render(<WSchoolID accept={(x) => (v = x)} />)
  const input = document.querySelector('input')
  input.value = ' 0042 '
  input.form.requestSubmit()
  expect(v === '0042' && !input.value)
}
import { TapPass as WTapPass } from '../src/TapPass.jsx'
export async function TapPass() {
  let reader, v
  window.NDEFReader = class {
    constructor() {
      reader = this
    }
    async scan() {}
  }
  render(<WTapPass accept={(x) => (v = x)} />)
  document.querySelector('button').click()
  const read = (x) =>
    reader.onreading({
      message: { records: [{ recordType: 'text', data: new TextEncoder().encode(x) }] },
    })
  read('invalid')
  expect(!v)
  const key = 'AF1-' + crypto.randomUUID()
  read(key)
  expect(v === key)
  render(null)
  delete window.NDEFReader
}
import { Kiosk as WKiosk } from '../src/Kiosk.jsx'
export async function Kiosk() {
  render(<WKiosk title="Day" />)
  const enter = (v) =>
    flushSync(() => {
      const x = document.querySelector('[name=pin]')
      x.value = v
      x.form.requestSubmit()
    })
  enter('1234')
  expect(document.querySelector('dialog').open)
  enter('2345')
  expect(document.querySelector('dialog').open)
  enter('1234')
  expect(!document.querySelector('dialog')?.open)
}
import { HeatMap as WHeatMap } from '../src/HeatMap.jsx'
export async function HeatMap() {
  render(
    <WHeatMap
      p={{}}
      rows={[
        { day: '2026-01-01', status: 'Absent' },
        { day: '2026-01-01', status: 'Present' },
      ]}
    />,
  )
  expect(document.querySelector('b').textContent === '50%')
}
import { Absences as WAbsences } from '../src/Absences.jsx'
export async function Absences() {
  render(
    <WAbsences
      rows={['Pending', 'Present', 'Absent', 'Excused'].map((status) => ({ status, student: '1' }))}
    />,
  )
  expect(document.body.textContent.includes('1 of 2 absent'))
}
import { Rankings as WRankings } from '../src/Rankings.jsx'
export async function Rankings() {
  render(
    <WRankings
      p={{}}
      rows={['Present', 'Absent', 'Late', 'Present'].map((status, i) => ({
        status,
        student: 'a',
        day: String(i),
        name: 'Ana',
      }))}
    />,
  )
  expect(
    document.body.textContent.includes('2 in a row') &&
      document.body.textContent.includes('Best streak 2'),
  )
}
import { SavedReports as WSavedReports } from '../src/SavedReports.jsx'
export async function SavedReports() {
  localStorage.removeItem('report:demo')
  let v
  render(<WSavedReports scope="demo" op={{ cols: ['name'] }} apply={(x) => (v = x)} />)
  const x = document.querySelector('input')
  x.value = 'Demo'
  flushSync(() => x.form.requestSubmit())
  flushSync(() => document.querySelectorAll('button')[1].click())
  expect(v.cols[0] === 'name')
}
import { PaperSheet as WPaperSheet } from '../src/PaperSheet.jsx'
export async function PaperSheet() {
  const orig = window.print
  let rows
  window.print = () => {
    rows = document.querySelectorAll('#paperRegister tbody tr').length
  }
  render(
    <WPaperSheet
      students={[
        { active: true, g: 'A', id: '1' },
        { active: true, g: 'B', id: '2' },
      ]}
      group="A"
      authorize={async () => {}}
    />,
  )
  document.querySelector('button').click()
  await new Promise((r) => setTimeout(r, 10))
  expect(rows === 1)
  window.print = orig
  render(null)
}
import { Digest as WDigest } from '../src/Digest.jsx'
export async function Digest() {
  render(<WDigest rows={[{ day: '2026', status: 'Pending' }]} p={{}} />)
  expect(document.body.textContent.includes('1 pending'))
  render(<WDigest rows={[{ day: '2026', status: 'Late' }]} p={{}} />)
  expect(document.body.textContent.includes('1 late') && document.body.textContent.includes('100%'))
}
import { Sheets as WS } from '../src/Sheets.jsx'
export async function Sheets() {
  const f = window.fetch,
    calls = []
  localStorage.clear()
  window.afHosted = { grant: async () => 'token' }
  window.fetch = async (url, opts) => {
    calls.push([url, JSON.parse(opts.body)])
    return Response.json({ spreadsheetId: 'sheet1' })
  }
  render(<WS scope="me" load={async () => [['=A']]} />)
  for (let i = 0; i < 2; i++) {
    document.querySelector('button').click()
    await new Promise((r) => setTimeout(r, 40))
  }
  expect(
    calls.length === 3 &&
      calls[2][1].requests[1].updateCells.rows[0].values[0].userEnteredValue.stringValue === '=A',
  )
  window.fetch = f
  delete window.afHosted
}
import { Agenda as WAgenda } from '../src/Agenda.jsx'
export async function Agenda() {
  const link = () => new URL(document.querySelector('a').href)
  render(<WAgenda sessions={[{ id: '1', day: '2026-12-31', name: 'Class & guests #1' }]} />)
  expect(link().searchParams.get('dates') === '20261231/20270101')
  expect(link().searchParams.get('text') === 'Class & guests #1')
  render(
    <WAgenda
      sessions={[{ id: '2', day: '2026-06-02', name: 'Class', start: '08:30', finish: '10:15' }]}
      zone="Asia/Manila"
    />,
  )
  expect(link().searchParams.get('dates') === '20260602T083000/20260602T101500')
  expect(link().searchParams.get('ctz') === 'Asia/Manila')
  expect(link().origin === 'https://calendar.google.com')
}
import { ShareReport } from '../src/ShareReport.jsx'
export async function Sharing() {
  const tick = () => new Promise((r) => setTimeout(r, 40))
  const button = (name) =>
    [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === name)
  let resolve, shared
  const choose = async (value) => {
    const select = document.querySelector('dialog select')
    select.value = value
    select.dispatchEvent(new Event('change', { bubbles: true }))
    await tick()
  }
  const rows = [
    { student: '1', day: '2026-12-01', status: 'Private 1' },
    {
      student: '2',
      day: '2026-12-02',
      status: 'Present',
      qr: 'Never share',
      account: 'private@example.org',
    },
  ]
  const load = (id) => (id === '1' ? new Promise((r) => (resolve = r)) : id === '2' ? rows : [])
  const view = (
    <ShareReport
      members={[
        { id: '1', name: 'Ana' },
        { id: '2', name: 'Zoë' },
        { id: '3', name: 'Joe' },
      ]}
      title="School"
      from="2026-12-01"
      to="2026-12-02"
      load={load}
    />
  )
  Object.defineProperty(navigator, 'share', {
    configurable: true,
    value: async (data) => {
      shared = data
    },
  })
  try {
    render(view)
    button('Share report').click()
    await tick()
    await choose('1')
    await choose('2')
    resolve(rows)
    await tick()
    button('Choose app').click()
    await tick()
    expect(
      shared.text.includes('Zoë') &&
        shared.text.includes('Present') &&
        !/Private 1|Never share|private@example/.test(shared.text),
    )
    Object.defineProperty(navigator, 'share', {
      configurable: true,
      value: async () => {
        throw new DOMException('Cancel', 'AbortError')
      },
    })
    button('Choose app').click()
    await tick()
    expect(document.body.textContent.includes('Sharing canceled'))
    await choose('3')
    expect(!button('Choose app') && !button('Download report'))
    delete navigator.share
    await choose('2')
    expect(!button('Choose app') && button('Download report'))
  } finally {
    delete navigator.share
    render(null)
  }
}
import { Layers as WL, Ordered } from '../src/Layers.jsx'
import { initial } from '../src/model.js'
import { defaultStudio } from '../src/themes.js'
import { checkTheme } from '../src/theme-engine.js'
export async function Layers() {
  const p = { ...initial(), studio: defaultStudio() }
  render(<WL p={p} patch={(x) => Object.assign(p.studio, x)} />)
  document.querySelectorAll('button')[1].click()
  checkTheme(p)
  render(
    <Ordered p={p}>
      <span>1</span>
      <span>2</span>
      {false}
      <span>4</span>
      <span>5</span>
    </Ordered>,
  )
  expect(document.body.textContent === '2145')
  p.studio.easy.layers = [0, 0]
  await rejects(() => checkTheme(p))
}
import { ClipBoard as WC } from '../src/ClipBoard.jsx'
export async function ClipBoard() {
  let v
  render(<WC group="Cards" t={{ duration: 400, effect: 'Tilt' }} />)
  flushSync(() => document.querySelector('button').click())
  render(<WC group="Page" apply={(x) => (v = x)} />)
  document.querySelectorAll('button')[1].click()
  expect(v.duration === 400 && !v.effect)
}
import { Timeline as WT } from '../src/Timeline.jsx'
export async function Timeline() {
  let v
  render(
    <WT
      clips={{ Page: { delay: 100, duration: 250, repeat: 2, name: 'Zoom' } }}
      list={['Page', 'Cards']}
      select={(x) => (v = x)}
    />,
  )
  document.querySelector('button').click()
  expect(v === 'Page' && document.body.textContent.includes('100–600 ms'))
}
import { translate } from '../src/Language.jsx'
export async function Language() {
  expect(
    translate('fil', 'Students') === 'Mga miyembro' &&
      translate('es', 'Reports') === 'Reports' &&
      translate('en', 'Reports') === 'Reports',
  )
}
import { Inbox as WInbox } from '../src/Inbox.jsx'
export async function Inbox() {
  let p
  render(<WInbox state={{ applicants: [{}] }} connection={{ count: 5 }} go={(x) => (p = x)} />)
  document.querySelector('button').click()
  expect(p === 'Settings' && document.body.textContent.includes('5 changes'))
}
import { Forecast as WF } from '../src/Forecast.jsx'
export async function Forecast() {
  render(
    <WF
      stats={{ bytes: 100 }}
      caps={{ bytes: 200, reads: 20, writes: 50, requests: 10 }}
      recent={[{ reads: 5, writes: 1, requests: 2 }]}
      samples={[{ day: new Date(Date.now() - 86400000).toISOString().slice(0, 10), bytes: 90 }]}
    />,
  )
  expect(document.body.textContent.includes('10 days') && document.body.textContent.includes('25.0%'))
}
import { Workspace } from '../src/workspace.jsx'
export async function WorkspaceLanguages() {
  localStorage.setItem('af.language', 'fil')
  render(<Workspace user={{ email: 'a@example.org' }} account={{ items: [] }} />)
  expect(
    document.body.textContent.includes('Mga tracker ko') &&
      document.body.textContent.includes('Sinalihan'),
  )
  const x = document.querySelector('footer select')
  expect(Array.from(x.options, (o) => o.value).join(',') === 'en,fil')
  x.value = 'en'
  flushSync(() => x.dispatchEvent(new Event('change', { bubbles: true })))
  expect(
    document.body.textContent.includes('My trackers') && localStorage.getItem('af.language') === 'en',
  )
  render(null)
  localStorage.setItem('af.language', 'es')
  render(<Workspace user={{ email: 'a@example.org' }} account={{ items: [] }} />)
  expect(
    document.querySelector('footer select').value === 'en' &&
      document.body.textContent.includes('My trackers'),
  )
  render(null)
  localStorage.removeItem('af.language')
}
