import React from 'react'
import { Check, LayoutGrid, GraduationCap, AlertCircle, ScanLine } from 'lucide-react'
import { play } from './motion-engine.js'
export function samplePlay(root, kind, clip) {
  if (!root || !clip) return () => {}
  const stops = Array.from(root.querySelectorAll('[data-fx-target]')).map((node, i) =>
    play(node, kind, clip, i),
  )
  return () => stops.forEach((stop) => stop())
}
export function MotionSample({ kind }) {
  switch (kind) {
    case 'Charts':
      return (
        <div className="chart">
          {[48, 72, 63, 91].map((n) => (
            <div key={n}>
              <small>{n}%</small>
              <b data-fx-target style={{ height: n * 0.62 }} />
            </div>
          ))}
        </div>
      )
    case 'Tables':
      return (
        <table>
          <tbody>
            {['Mia Santos', 'Ara Reyes', 'Ben Cruz'].map((name) => (
              <tr key={name} data-fx-target>
                <td>{name}</td>
                <td>Present</td>
              </tr>
            ))}
          </tbody>
        </table>
      )
    case 'Loading':
      return (
        <p role="status" data-fx-target>
          Loading tracker…
        </p>
      )
    case 'Notifications':
      return (
        <div className="note" data-fx-target>
          Session opened
        </div>
      )
    case 'Error':
      return (
        <div className="note row" data-fx-target>
          <AlertCircle size={18} />
          Invalid QR code
        </div>
      )
    case 'Success':
      return (
        <div className="note" data-result="success" data-fx-target>
          Attendance saved
        </div>
      )
    case 'Scanner':
      return (
        <div className="scanWindow" data-fx-target>
          <ScanLine size={48} />
        </div>
      )
    case 'Forms':
      return (
        <label className="field">
          <span>Student name</span>
          <input data-fx-target readOnly value="Mia Santos" />
        </label>
      )
    case 'Navigation':
      return (
        <button className="current" data-fx-target>
          <LayoutGrid size={18} /> Overview
        </button>
      )
    case 'Buttons':
      return (
        <button className="primary" data-fx-target>
          <Check size={18} /> Check in
        </button>
      )
    case 'Logo':
      return (
        <div className="org row" data-fx-target>
          <GraduationCap />
          Westbridge
        </div>
      )
    case 'Cards':
      return (
        <div className="card" data-fx-target>
          <small>Attendance</small>
          <h2>92%</h2>
        </div>
      )
    case 'Dialogs':
      return (
        <div className="card sampleDialog" data-fx-target>
          <h3>Add student</h3>
          <small>Grade 10 · East</small>
        </div>
      )
    default:
      return (
        <div className="miniPage" data-fx-target>
          <strong>Overview</strong>
          <div>28 students present</div>
        </div>
      )
  }
}
