import { rule } from './policy.js'
import init from 'sql.js'
import binary from 'sql.js/dist/sql-wasm-browser.wasm'
import { run, schema } from '../cloud/engine.js'
import { clock, id } from './model.js'
let sqlite
export async function simulate(p, rid) {
  const SQL = await (sqlite ??= init({ wasmBinary: binary })),
    db = new SQL.Database()
  function q(sql, ...params) {
    const res = db.exec(sql, params)[0]
    return res
      ? res.values.map((line) => Object.fromEntries(res.columns.map((k, i) => [k, line[i]])))
      : []
  }
  schema.forEach((s) => q(s))
  const user = { email: 'director@example.org', uid: 'owner-id', fresh: true }
  const config = { ...p, owner: user.email }
  run(q, config, user, { action: 'activate' }, true)
  const g = p.groups[0] || 'Grade 10'
  q(
    'INSERT INTO staff VALUES(?,?,?,?)',
    'staff-id',
    'staff@example.org',
    rid === 'owner' ? p.roles[0]?.id || 'demo' : rid,
    JSON.stringify([g]),
  )
  const names = [
    'Mia Santos',
    'Eli Garcia',
    'Sofia Cruz',
    'Jia Li',
    'Luis Flores',
    'Aiden Yu',
    'Ana Reyes',
    'Oliver Park',
    'Isla Tan',
    'Zoe Chen',
    'Theo Ramos',
    'Max Lee',
    'Anna Rivera',
    'Noah Lim',
    'Luca Silva',
    'Liam Costa',
    'Nora Kim',
    'James Flores',
    'Mika Lee',
    'Sarah Choi',
  ]
  names.forEach((n, i) =>
    q('INSERT INTO students VALUES(?,?,?,?,1)', 'S-' + (101 + i), n, g, 'AF1-' + id()),
  )
  q("INSERT INTO profiles SELECT id,'{}',0 FROM students")
  q('INSERT INTO enrollments SELECT ?,id,g FROM students', p.year)
  for (let d = 6; d >= 0; d--) {
    let day = clock(p.zone, Date.now() - d * 86400000).date,
      sid = id()
    q(
      'INSERT INTO sessions VALUES(?,?,?,?,?,?,?,?,?)',
      sid,
      p.type,
      g,
      day,
      d ? 1 : 0,
      p.start,
      p.grace,
      +p.checkout,
      d ? p.end : '23:59',
    )
    q('INSERT INTO policy VALUES(?,?)', sid, JSON.stringify(rule(p, day)))
    names.forEach((n, i) => {
      const status =
        i >= [16, 17, 13, 18, 15, 17, 14][d]
          ? d
            ? 'Absent'
            : 'Pending'
          : i % 8 === 2
            ? 'Late'
            : 'Present'
      q(
        'INSERT INTO marks VALUES(?,?,?,?,?,?,?,?)',
        sid,
        'S-' + (101 + i),
        n,
        status,
        ['Present', 'Late'].includes(status) ? (status === 'Late' ? '08:32' : '07:20') : null,
        null,
        null,
        null,
      )
    })
  }
  q(
    'INSERT INTO visits SELECT sid,student,arrival,departure,lower(hex(randomblob(16))) FROM marks WHERE arrival IS NOT NULL',
  )
  const actor = rid === 'owner' ? user : { uid: 'staff-id', email: 'staff@example.org', fresh: true }
  const api = async (b) => {
    q('BEGIN')
    try {
      const result = run(q, config, actor, b)
      q('COMMIT')
      return result
    } catch (e) {
      q('ROLLBACK')
      throw e
    }
  }

  api.dispose = () => db.close()
  return api
}
