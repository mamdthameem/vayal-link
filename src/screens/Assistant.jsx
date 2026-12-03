import { useEffect, useRef, useState } from 'react'
import { useT } from '../lib/i18n'
import { Page } from '../components/ui'
import { backend } from '../lib/backend'

// Minimal formatting for AI replies: **bold**, *italic*, bullet lines.
function inline(line, key) {
  return line.split(/(\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g).map((part, i) =>
    /^\*\*[^*]+\*\*$/.test(part) ? <b key={key + i}>{part.slice(2, -2)}</b> : /^\*[^*\s][^*]*\*$/.test(part) ? <i key={key + i}>{part.slice(1, -1)}</i> : part,
  )
}
function Rich({ text }) {
  return (
    <span className="rich">
      {String(text)
        .replace(/^#{1,6}\s*/gm, '')
        .split('\n')
        .map((line, i) => {
          const bullet = line.match(/^\s*[*-]\s+(.*)$/)
          return (
            <span key={i} className={bullet ? 'li' : 'ln'}>
              {bullet ? '• ' : ''}
              {inline(bullet ? bullet[1] : line, i + '-')}
            </span>
          )
        })}
    </span>
  )
}

const FAQ = ['book', 'pool', 'sell', 'rescue', 'provider']
// Chat survives moving between screens (cleared when the app restarts).
let saved = []

export default function Assistant() {
  const { t, s, lang } = useT()
  const me = s.users.find((u) => u.id === s.session.userId)
  const [msgs, setMsgs] = useState(saved)
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)
  useEffect(() => {
    saved = msgs
    end.current?.scrollIntoView?.({ behavior: 'smooth', block: 'end' })
  }, [msgs, busy])

  const ask = async (question, faq) => {
    question = question.trim()
    if (!question || busy) return
    const next = [...msgs, { role: 'user', content: question }]
    setMsgs(next)
    setText('')
    setBusy(true)
    let reply = null
    let note = null
    try {
      if (!backend?.ask) throw new Error('no server')
      const res = await backend.ask({ messages: next.filter((m) => !m.local), lang, roles: me?.roles || [] })
      reply = res?.reply || (res?.refused ? t('assistant_error') : null)
      if (!reply) throw new Error(res?.error || 'empty')
    } catch {
      // No AI available: built-in answer for the common questions.
      if (faq) {
        reply = t('faq_a_' + faq)
        note = t('assistant_offline_note')
      } else reply = t('assistant_error')
    }
    setMsgs((m) => [...m, { role: 'assistant', content: reply, note, local: !!note || reply === t('assistant_error') }])
    setBusy(false)
  }

  return (
    <Page
      title={'🤖 ' + t('assistant')}
      right={
        msgs.length > 0 && (
          <button className="link-btn light" onClick={() => setMsgs([])}>
            {t('clear_chat')}
          </button>
        )
      }
    >
      <div className="chat">
        <div className="bubble bot">{t('assistant_intro')}</div>
        {msgs.length === 0 && (
          <div className="faq-chips">
            {FAQ.map((k) => (
              <button key={k} className="chip-btn" onClick={() => ask(t('faq_q_' + k), k)}>
                {t('faq_q_' + k)}
              </button>
            ))}
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={'bubble ' + (m.role === 'user' ? 'me' : 'bot')}>
            {m.note && <small className="sub">{m.note}</small>}
            <Rich text={m.content} />
          </div>
        ))}
        {busy && <div className="bubble bot typing">{t('assistant_thinking')}</div>}
        <p className="disclaimer">ⓘ {t('ai_disclaimer')}</p>
        <div ref={end} />
      </div>
      <form
        className="chat-input"
        onSubmit={(e) => {
          e.preventDefault()
          ask(text)
        }}
      >
        <textarea rows={1} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('ask_placeholder')} maxLength={1500} />
        <button className="btn" disabled={busy || !text.trim()}>
          {t('send')}
        </button>
      </form>
    </Page>
  )
}
