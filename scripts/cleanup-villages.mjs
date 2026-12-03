// One-off cleanup of mistyped villages on the shared server (run from GitHub Actions).
// Deletes the listed junk villages only if nothing references them; renames a block
// typed during the text-box version to its official name.
const U = 'https://vfphpupwpfhzlolxpvan.supabase.co/rest/v1/vl_records'
const K = 'sb_publishable_BlKZkeEyiXD_B57cOmkIvA_AzVpJNDr'
const H = { apikey: K, Authorization: 'Bearer ' + K, 'content-type': 'application/json' }
const JUNK = ['v_mx6xs12z9px9g', 'v_mx6xt44fm2vlk', 'v_mx6xtdbwfs738', 'v_mx6za4ljrkx2r']
const RENAME_BLOCK = { Kilpennathur: 'Keelpennathur' }
const rows = await (await fetch(U + '?select=coll,id,data', { headers: H })).json()
const out = []
for (const id of JUNK) {
  const used = rows.filter((r) => r.coll !== 'audit' && !(r.coll === 'villages' && r.id === id) && JSON.stringify(r.data).includes('"' + id + '"'))
  if (used.length) { out.push(`kept ${id} (used by ${used.map((r) => r.coll + '/' + r.id).join(',')})`); continue }
  const r = await fetch(`${U}?coll=eq.villages&id=eq.${id}`, { method: 'DELETE', headers: H })
  out.push(`deleted ${id}: ${r.status}`)
}
for (const r of rows.filter((r) => r.coll === 'villages' && RENAME_BLOCK[r.data.block] && r.data.district === 'Tiruvannamalai')) {
  const data = { ...r.data, block: RENAME_BLOCK[r.data.block] }
  const res = await fetch(U, { method: 'POST', headers: { ...H, Prefer: 'resolution=merge-duplicates' }, body: JSON.stringify([{ coll: 'villages', id: r.id, data }]) })
  out.push(`renamed block of ${r.id}: ${res.status}`)
}
console.log('::notice title=Cleanup::' + out.join(' | '))
