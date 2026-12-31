import { useEffect, useRef, useState } from 'react'
import {
  ArrowUp,
  ArrowRight,
  AtSign,
  Clock3,
  LockKeyhole,
  MessageSquareText,
  Paperclip,
  Plus,
  Square,
  PanelRightClose,
  FileText,
} from 'lucide-react'
import { useApp } from '@/app/providers'
import { job, type Answer, type Case, type Proposal } from '@/shared/api/client'
import { Avatar, Icon, Notice, Source } from '@/shared/ui'
import { useText } from '@/shared/i18n'
type Message = { text: string; answer?: Answer; proposal?: Proposal }
type Props = {
  run?: string
  scope: string
  cases: Case[]
  change: (scope: string) => void
  open: (c: Case) => void
  queue: () => void
  close: () => void
  live: boolean
  proposal?: (p: Proposal) => void
}
export function ChatWindow({ run, scope, cases, change, open, queue, close, live, proposal }: Props) {
  const { user, agents, config, go, prefs } = useApp(),
    t = useText()
  const [draft, set] = useState(''),
    [messages, show] = useState<Message[]>([]),
    [mode, choose] = useState(proposal ? 'build' : 'ask'),
    [error, fail] = useState(''),
    [busy, lock] = useState(false),
    [attached, attach] = useState(false),
    [mentions, toggle] = useState(false)
  const scroll = useRef<HTMLDivElement>(null),
    ctrl = useRef<AbortController | null>(null),
    bottom = useRef(true)
  const item = cases.find((c) => c.case_ref === scope)
  const agent = agents.find((a) => a.id === scope) || agents.find((a) => 'desk.' + a.id === item?.desk_id)
  const latest = messages.at(-1)
  const stale = Boolean(latest?.answer?.case_version &&
    cases.find((c) => c.case_ref === latest.answer?.case_ref)?.version !== latest.answer.case_version)

  useEffect(() => {
    if (bottom.current && scroll.current) scroll.current.scrollTop = scroll.current.scrollHeight
  }, [messages])
  useEffect(() => () => ctrl.current?.abort(), [])
  function clear() {
    ctrl.current?.abort()
    set('')
    show([])
    attach(false)
    fail('')
    lock(false)
  }
  async function send(value = draft, confirmed = false, template_id?: Proposal['template_id']) {
    if (!value.trim() || busy || !live || stale) return
    const c = new AbortController()
    ctrl.current = c
    fail('')
    lock(true)
    try {
      const msg: Message = { text: value }
      if (mode === 'build') {
        msg.proposal = await job<Proposal>(
          '/proposals',
          { prompt: value, confirmed, template_id, locale: prefs.locale },
          c.signal,
        )
        if (msg.proposal.graph) proposal?.(msg.proposal)
      } else
        msg.answer = await job<Answer>(
          '/assistant/queries',
          {
            text: value,
            scope_ref: scope,
            run_id: run,
            case_version: item?.version,
            artifact_refs: attached ? [item?.checklist_id] : [],
            locale: prefs.locale,
          },
          c.signal,
        )
      if (!c.signal.aborted) {
        show((old) => [...old, msg])
        set('')
        attach(false)
      }
    } catch (e) {
      if (!c.signal.aborted) {
        fail(String(e))
        set(value)
      }
    } finally {
      if (!c.signal.aborted) lock(false)
    }
  }
  return (
    <>
      <div className="panel-head">
        <MessageSquareText />
        <strong>{t('Assistant', '助理')}</strong>
        <span className="spacer" />
        <Icon label={t('New conversation', '新對話')} onClick={clear}>
          <Plus />
        </Icon>
        <Icon label={t('Close assistant', '關閉助理')} onClick={close}>
          <PanelRightClose />
        </Icon>
      </div>
      <div
        className="scroll chat"
        ref={scroll}
        onScroll={(e) => {
          const x = e.currentTarget
          bottom.current = x.scrollHeight - x.scrollTop - x.clientHeight < 75
        }}
      >
        <div className="scope row">
          <LockKeyhole />
          {t('Scope', '範圍')}
          <select aria-label={t('Scope', '範圍')} value={scope} onChange={(e) => change(e.target.value)}>
            <option value="team">Trade Finance</option>
            {agents.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
            {cases.map((c) => (
              <option key={c.case_ref}>{c.case_ref}</option>
            ))}
          </select>
          {item && <code>v{item.version}</code>}
          <span className="spacer" />
          {mode === 'ask' ? t('Read only', '唯讀') : t('Draft', '草稿')}
        </div>
        {!messages.length && (
          <div className="prompts">
            <div className="row">
              {agent ? <Avatar desk={agent.desk_id} /> : <img width="30" src="/mark.svg" />}
              <strong>{agent?.name || 'ATOMS'}</strong>
            </div>
            <p>
              {mode === 'build'
                ? t(
                    'Describe a routine for your team. You can review every step before saving.',
                    '描述團隊的工作流程。儲存前可檢查每個步驟。',
                  )
                : t(
                    'Choose a case to check its documents and see what needs your attention.',
                    '選擇個案以檢查文件及待辦事項。',
                  )}
            </p>
            {mode === 'ask' ? (
              (item ? [item] : cases.filter((c) => c.state === 'WAITING_APPROVAL')).map((c) => (
                <button
                  key={c.case_ref}
                  className="suggest"
                  disabled={!live}
                  onClick={() =>
                    send(t('Why is ' + c.case_ref + ' waiting for me?', c.case_ref + ' 為何等待我處理？'))
                  }
                >
                  <span>
                    {c.alias} · {c.case_ref}
                    <small>{t('Why is this waiting for me?', '為何等待我處理？')}</small>
                  </span>
                  <ArrowRight />
                </button>
              ))
            ) : (
              <button
                className="suggest"
                onClick={() =>
                  set(
                    t(
                      "Review my team's import invoices at 9 am every business day. Draft a reminder for missing documents and send complete files to a specialist.",
                      '每個工作天早上九時檢查進口發票。草擬欠件提示並轉交完整文件。',
                    ),
                  )
                }
              >
                {t('Daily import invoice check', '每日進口發票檢查')}
                <ArrowRight />
              </button>
            )}
          </div>
        )}
        {messages.map((m, i) => {
          const a = m.answer,
            p = m.proposal,
            ref = cases.find((c) => c.case_ref === a?.case_ref)
          return (
            <div key={i}>
              <p className="bubble">{m.text}</p>
              <div className="row">
                {agent ? <Avatar desk={agent.desk_id} /> : <img src="/mark.svg" width="30" />}
                <b>{agent?.name || 'ATOMS'}</b>
              </div>
              {a && (
                <>
                  <p>{a.answer}</p>
                  {a.citations.length > 0 && (
                    <div className="evidence">
                      <small>
                        {t('Evidence', '證據')} · {a.case_ref} · v{a.case_version}
                      </small>
                      {a.citations.map((c) => (
                        <Source key={c.url} path={c.url}>
                          <FileText />
                          {c.label}
                        </Source>
                      ))}
                    </div>
                  )}
                  {a.allowed_actions.includes('review') &&
                    ref &&
                    ref.version === a.case_version &&
                    ref.state === 'WAITING_APPROVAL' && (
                      <>
                        <p className="amber row">
                          <Clock3 />
                          {t('Awaiting a human decision', '等待人員決定')}
                        </p>
                        <button className="primary wide" onClick={() => open(ref)}>
                          {t('Review draft', '覆核草稿')}
                          <ArrowRight />
                        </button>
                      </>
                    )}
                  {a.allowed_actions.includes('queue') && (
                    <button className="outline" onClick={queue}>
                      {t('Open queue', '開啟佇列')}
                    </button>
                  )}
                </>
              )}
              {p?.question && (
                <>
                  <p>{t(p.question, '確認資料集、貿易營運組、工作天上午九時及獨立覆核者。')}</p>
                  {(['trade_hk', 'loans', 'invoices'] as const)
                    .filter((ds) => !p.template_id || p.template_id === ds)
                    .map((ds) => (
                      <button className="suggest" key={ds} onClick={() => send(m.text, true, ds)}>
                        {ds} · {t('Preview workflow', '預覽流程')}
                        <ArrowRight />
                      </button>
                    ))}
                </>
              )}
              {p?.graph && !proposal && (
                <button
                  className="primary"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('proposal', { detail: p }))
                    go('/builder/new')
                  }}
                >
                  {t('Preview in Builder', '在編輯器中預覽')}
                </button>
              )}
            </div>
          )
        })}
        {stale && (
          <Notice
            error={t('Case changed. Start a new conversation.', '個案已更新，請開始新對話。')}
            retry={clear}
          />
        )}
        {error && <Notice error={error} retry={() => send()} />}
      </div>
      <div className="composer-area">
        <small>
          {config.model === 'rules'
            ? mode === 'ask'
              ? t('Rules · Verified fields', '規則 · 已核實欄位')
              : t('Templates only', '只限範本')
            : 'Model API'}
        </small>
        {mentions && (
          <div className="row wrap">
            {agents.map((a) => (
              <button
                key={a.id}
                onClick={() => {
                  change(a.id)
                  toggle(false)
                }}
              >
                @{a.name}
              </button>
            ))}
          </div>
        )}
        <div className="composer">
          {attached && <small>{t('Checklist attached', '已附加清單')}</small>}
          <textarea
            aria-label={t('Message', '訊息')}
            rows={2}
            placeholder={
              mode === 'ask' ? t('Ask about this case…', '詢問個案…') : t('Describe a change…', '描述更改…')
            }
            value={draft}
            onChange={(e) => {
              set(e.target.value)
              e.target.style.height = 'auto'
              e.target.style.height = Math.min(132, e.target.scrollHeight) + 'px'
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void send()
              }
            }}
          />
          <div className="row">
            <Icon
              label={t('Attach checklist', '附加清單')}
              disabled={!item?.checklist_id}
              aria-pressed={attached}
              onClick={() => attach(!attached)}
            >
              <Paperclip />
            </Icon>
            <Icon label={t('Mention agent', '提及代理')} onClick={() => toggle(!mentions)}>
              <AtSign />
            </Icon>
            <span className="spacer" />
            <select aria-label={t('Mode', '模式')} value={mode} onChange={(e) => choose(e.target.value)}>
              {run && <option value="ask">{t('Ask', '提問')}</option>}
              {user.role === 'maker' && <option value="build">{t('Build', '建立')}</option>}
            </select>
            <button
              aria-label={busy ? t('Stop', '停止') : t('Send', '傳送')}
              className="primary icon"
              disabled={!busy && (!draft.trim() || !live || stale)}
              onClick={() => {
                if (busy) {
                  ctrl.current?.abort()
                  lock(false)
                } else void send()
              }}
            >
              {busy ? <Square /> : <ArrowUp />}
            </button>
          </div>
        </div>
      </div>
    </>
  )
}
