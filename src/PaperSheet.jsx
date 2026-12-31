import React, { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { flushSync } from 'react-dom'
export function PaperSheet({ students, group, title, authorize }) {
  const [print, P] = useState(false),
    [error, E] = useState('')
  const list = students.filter((x) => x.active && (!group || group === x.g))
  useEffect(() => {
    const end = () => P(false)
    window.addEventListener('afterprint', end)
    return () => window.removeEventListener('afterprint', end)
  }, [])
  if (!authorize || !list.length) return null
  return (
    <>
      <button
        className="noprint"
        onClick={async () => {
          try {
            await authorize()
            flushSync(() => P(true))
            if (window.AttendForgeFiles) window.AttendForgeFiles.print()
            else window.print()
          } catch (e) {
            E(e.message)
          }
        }}
      >
        Print blank register / PDF
      </button>
      {error}
      {print &&
        createPortal(
          <section id="paperRegister">
            <style>
              {
                '@media screen{#paperRegister{display:none}}@media print{body > :not(#paperRegister){display:none!important}#paperRegister{display:block!important;background:white;color:black}#paperRegister table{width:100%;border-collapse:collapse}#paperRegister td,#paperRegister th{border:1px solid #222;padding:8px}#paperRegister tr{break-inside:avoid}}'
              }
            </style>
            <h1>{title}</h1>
            <p>{group} · Date ___________ Session _______________</p>
            <table>
              <thead>
                <tr>
                  {['ID', 'Name', 'In', 'Out', 'Signature'].map((x) => (
                    <th key={x}>{x}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {list.map((x) => (
                  <tr key={x.id}>
                    <td>{x.id}</td>
                    <td>{x.name}</td>
                    <td />
                    <td />
                    <td />
                  </tr>
                ))}
              </tbody>
            </table>
          </section>,
          document.body,
        )}
    </>
  )
}
