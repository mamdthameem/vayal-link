// Test-only stand-in for the Supabase table + realtime, used to simulate
// several phones locally:  node scripts/mock-backend.cjs 8787
// then build with VITE_MOCK_BACKEND=http://localhost:8787
const http = require('http')
const rows = new Map() // 'coll/id' -> {coll,id,data}
const clients = new Set()
let down = false // simulate a network outage: POST /down {down:true}
const send = (msg) => clients.forEach((c) => c.write('data: ' + JSON.stringify(msg) + '\n\n'))
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' }
http
  .createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    if (req.method === 'OPTIONS') return res.writeHead(204, cors).end()
    if (url.pathname === '/down') {
      let b = ''
      req.on('data', (d) => (b += d)).on('end', () => {
        down = JSON.parse(b).down
        if (down) clients.forEach((c) => c.destroy())
        res.writeHead(200, cors).end('{}')
      })
      return
    }
    if (down) return res.writeHead(503, cors).end()
    if (url.pathname === '/events') {
      res.writeHead(200, { ...cors, 'content-type': 'text/event-stream', 'cache-control': 'no-cache' })
      res.write(': hi\n\n')
      clients.add(res)
      req.on('close', () => clients.delete(res))
      return
    }
    const json = (x) => res.writeHead(200, { ...cors, 'content-type': 'application/json' }).end(JSON.stringify(x))
    if (url.pathname === '/all') return json([...rows.values()])
    if (url.pathname === '/one') return json(rows.get(url.searchParams.get('coll') + '/' + url.searchParams.get('id')) || null)
    if (url.pathname === '/stats') {
      const by = {}
      rows.forEach((r) => (by[r.coll] = (by[r.coll] || 0) + 1))
      return json(by)
    }
    let b = ''
    req.on('data', (d) => (b += d)).on('end', () => {
      const body = b ? JSON.parse(b) : null
      if (url.pathname === '/assistant') {
        // Test stand-in for the AI function: echoes the language and last question.
        if (process.env.MOCK_AI_DOWN) return res.writeHead(500, cors).end('{}')
        const last = body.messages[body.messages.length - 1].content
        return json({ reply: `[${body.lang}] You asked: ${last} (turns: ${body.messages.length}, roles: ${body.roles.join(',')})` })
      }
      if (url.pathname === '/upsert')
        body.forEach((r) => {
          const k = r.coll + '/' + r.id
          const type = rows.has(k) ? 'UPDATE' : 'INSERT'
          rows.set(k, { coll: r.coll, id: r.id, data: r.data })
          send({ type, new: { coll: r.coll, id: r.id, data: r.data } })
        })
      else if (url.pathname === '/remove')
        body.forEach(({ coll, id }) => rows.delete(coll + '/' + id) && send({ type: 'DELETE', new: {}, old: { coll, id } }))
      else if (url.pathname === '/removeAll') {
        ;[...rows.values()].forEach(({ coll, id }) => send({ type: 'DELETE', new: {}, old: { coll, id } }))
        rows.clear()
      }
      json({ ok: true })
    })
  })
  .listen(+process.argv[2] || 8787, () => console.log('mock backend up'))
