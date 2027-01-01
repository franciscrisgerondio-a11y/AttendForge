import React from 'react'
export function SchoolID({ accept }) {
  const commit = (raw) => {
    const value = raw.trim()
    if (value && value.length <= 80) accept(value)
  }
  return (
    <details>
      <summary>School ID & barcode reader</summary>
      <p>
        Start the camera above to scan a printed barcode. Its value must match the student ID, including
        any leading zeroes. You can also type the ID here or use a USB reader.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const field = e.target.elements.namedItem('badge')
          commit(field.value)
          field.value = ''
          field.focus()
        }}
      >
        <input name="badge" maxLength={80} required autoComplete="off" aria-label="Scan ID barcode" />
        <button>Record ID</button>
      </form>
    </details>
  )
}
