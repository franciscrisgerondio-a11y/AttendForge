import React, { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Field } from './ui.jsx'
export function ConfirmRemoval({ title, address, local = false, cancel, remove }) {
  const [value, set] = useState(''),
    [pending, busy] = useState(false),
    [error, fail] = useState('')
  return (
    <form
      className="stack removal"
      onSubmit={async (e) => {
        e.preventDefault()
        if (pending || value !== title) return
        busy(true)
        fail('')
        try {
          await remove(value)
        } catch (e) {
          fail(e.message)
        } finally {
          busy(false)
        }
      }}
    >
      <div className="note warn">
        <strong>{title}</strong>
        {address && <small>{address}</small>}
        <p>
          {local
            ? 'Permanently erase this local roster, scans and recovery copy from this browser. Published copies are separate.'
            : 'This permanently deletes the shared roster, attendance history, invitations and staff access for everyone. Offline copies and previously exported files may remain.'}
        </p>
        <p>Sync any pending scans and save a backup first. You cannot undo this here.</p>
      </div>
      <Field
        label="Confirm tracker name"
        value={value}
        autoComplete="off"
        help={'Type “' + title + '” to confirm.'}
        onChange={set}
      />
      {error && <p role="alert">{error}</p>}
      <div className="row wrap">
        <button type="button" disabled={pending} onClick={cancel}>
          Cancel
        </button>
        <button className="danger" disabled={pending || value !== title}>
          <Trash2 />
          {pending ? 'Deleting…' : 'Permanently delete'}
        </button>
      </div>
    </form>
  )
}
