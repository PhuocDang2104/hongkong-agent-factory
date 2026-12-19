import { useState, useEffect } from 'react'
import { Clock3, LockKeyhole, FileText, CheckCircle2, ArrowRight } from 'lucide-react'
import { api, type Case, type Ticket } from '@/shared/api/client'
import { Head, Notice, Source } from '@/shared/ui'
import { useLabel, useText, time } from '@/shared/i18n'
export function ApprovalDrawer({
  item,
  close,
  live,
  update,
  seq,
}: {
  item: Case
  close: () => void
  live: boolean
  update: () => void
  seq: number
}) {
  const id = item.approval_id
  const t = useText(),
    label = useLabel()
  const [ticket, set] = useState<Ticket>(),
    [busy, lock] = useState(false),
    [error, fail] = useState(''),
    [reason, explain] = useState(''),
    [edit, write] = useState(''),
    [mode, choose] = useState(''),
    [updatedCase, showUpdated] = useState(false),
    [invalid, block] = useState(false)
  async function load() {
    if (id)
      try {
        const fresh = await api<Ticket>('/approvals/' + id)
        set(fresh)
        if (fresh.status !== 'OPEN') choose('')
      } catch (e) {
        fail(String(e))
      }
  }
  useEffect(() => {
    void load()
  }, [id, item.version, seq])
  useEffect(() => {
    function invalidate(e: Event) {
      if ((e as CustomEvent).detail === item.case_ref) block(true)
    }
    window.addEventListener('invalidate', invalidate)
    return () => window.removeEventListener('invalidate', invalidate)
  }, [item.case_ref])
  async function submit(action: string) {
    if (!ticket || busy || !live || invalid) return
    lock(true)
    fail('')
    try {
      const url = '/approvals/' + id
      const latest = await api<Ticket>(url)
      if (
        latest.draft_hash !== ticket.draft_hash ||
        latest.version !== ticket.case_version ||
        (action !== 'edit' && !latest.can_decide)
      ) {
        set(latest)
        throw new Error(latest.version !== ticket.case_version ? 'STALE_CASE' : 'ALREADY_DECIDED')
      }
      await api(
        url + (action === 'edit' ? '/edits' : '/decisions'),
        action === 'edit'
          ? { draft_hash: ticket.draft_hash, body: edit }
          : { draft_hash: ticket.draft_hash, decision: action, reason },
      )
      await load()
      choose('')
      update()
    } catch (e) {
      fail(String(e))
      await load()
    } finally {
      lock(false)
    }
  }
  const stale = ticket?.status === 'STALE' || (ticket && item.version !== ticket.case_version)
  return (
    <>
      <Head title={t('Review', '覆核') + ' / ' + item.case_ref} back={close} />
      <div className="scroll pad review">
        {error && <Notice error={error} retry={load} />}
        {!id || updatedCase ? (
          <>
            <h2>
              {item.alias} · {item.case_ref} · v{item.version}
            </h2>
            <p>{label(item.state)}</p>
            {item.reason && <p>{label(item.reason)}</p>}
            {updatedCase && ticket?.documents.map((doc) => (
              <p key={doc.id}><Source path={'/documents/' + doc.id}>{label(doc.kind)} · {t('page 1', '第 1 頁')}</Source></p>
            ))}
            {item.checklist_id && (
              <Source path={'/artifacts/' + item.checklist_id}>{t('Document checklist', '文件清單')}</Source>
            )}
            {item.receipt_id && (
              <p>
                <Source path={'/receipts/' + item.receipt_id}>
                  {t('Receipt', '收據')} {item.receipt_id.slice(0, 8)}
                </Source>
              </p>
            )}
          </>
        ) : !ticket ? (
          <p>{t('Loading…', '載入中…')}</p>
        ) : (
          <>
            <div className={'row ' + (stale ? 'red' : ticket.receipt_id ? 'mint' : 'amber')}>
              {stale ? <LockKeyhole /> : ticket.receipt_id ? <CheckCircle2 /> : <Clock3 />}
              <b>
                {stale
                  ? t('Draft blocked · case changed', '已阻止草稿 · 個案更新')
                  : ticket.receipt_id
                    ? t('Receipt recorded', '已記錄收據')
                    : ticket.status === 'OPEN'
                      ? t('Waiting for review', '等待覆核')
                      : label(ticket.status)}
              </b>
            </div>
            <h2>
              {ticket.alias} · {ticket.case_ref}
            </h2>
            <small>
              {t('Draft', '草稿')} v{ticket.case_version} · {ticket.creator} · {t('Due', '到期')}{' '}
              {time(ticket.expires_at)} HKT
            </small>
            {stale && (
              <p role="alert">
                {t(
                  'New evidence arrived. The old reminder is blocked. A specialist will check the updated file.',
                  '已收到新文件，舊提示已停止。專員將檢查更新的文件。',
                )}{' '}
                v{ticket.case_version} → v{ticket.version}
              </p>
            )}
            <section>
              <h4>{t('Evidence', '證據')}</h4>
              {ticket.required.map((k) => {
                const d = ticket.documents.find((doc) => doc.kind === k)
                return (
                  <div key={k} className="proof">
                    <FileText />
                    {d ? (
                      <Source path={'/documents/' + d.id}>
                        {label(k)} · {t('page 1', '第 1 頁')}
                      </Source>
                    ) : (
                      label(k)
                    )}
                    <span className="spacer" />
                    <small className={d ? 'mint' : 'amber'}>
                      {d ? t('On file', '已收到') : t('Missing', '欠缺')}
                    </small>
                  </div>
                )
              })}
              {ticket.checklist_id && (
                <Source path={'/artifacts/' + ticket.checklist_id}>
                  {t('Document checklist', '文件清單')}
                </Source>
              )}
              {ticket.brief_id && (
                <Source path={'/artifacts/' + ticket.brief_id}>{t('Case brief', '個案摘要')}</Source>
              )}
            </section>
            {!stale && (
              <section>
                <h4>{t('Reminder preview', '提示預覽')}</h4>
                {mode === 'edit' ? (
                  <textarea value={edit} rows={7} onChange={(e) => write(e.target.value)} />
                ) : (
                  <p>{ticket.body}</p>
                )}
                {ticket.reason && <p>{ticket.reason}</p>}
                {ticket.receipt_id && (
                  <Source path={'/receipts/' + ticket.receipt_id}>
                    {t('Receipt', '收據')} · {ticket.receipt_id.slice(0, 8)}
                  </Source>
                )}
              </section>
            )}
            {mode === 'return' && (
              <label>
                {t('Return reason', '退回原因')}
                <textarea value={reason} onChange={(e) => explain(e.target.value)} maxLength={300} />
              </label>
            )}
          </>
        )}
      </div>
      {ticket && !updatedCase && (
        <div className="review-actions">
          <small className="row">
            <LockKeyhole />
            {t('Test inbox only · No external email', '只限測試收件匣 · 不發送外部電郵')}
          </small>
          {stale ? (
            <button
              className="primary"
              onClick={() => {
                update()
                showUpdated(true)
              }}
            >
              {t('Open updated case', '開啟更新個案')} <ArrowRight />
            </button>
          ) : mode ? (
            <>
              <button onClick={() => choose('')}>{t('Cancel', '取消')}</button>
              <button
                className="primary"
                disabled={busy || !live || invalid || !(mode === 'return' ? reason : edit).trim()}
                onClick={() => submit(mode)}
              >
                {mode === 'return' ? t('Confirm return', '確認退回') : t('Save new draft', '儲存新草稿')}
              </button>
            </>
          ) : (
            <>
              {ticket.can_decide && (
                <>
                  <button
                    className="outline"
                    disabled={!live || busy || invalid}
                    onClick={() => choose('return')}
                  >
                    {t('Return for edits', '退回修改')}
                  </button>
                  <button
                    className="primary"
                    disabled={!live || busy || invalid}
                    onClick={() => submit('approve')}
                  >
                    {t('Approve to test inbox', '批准送至測試收件匣')}
                  </button>
                </>
              )}
              {ticket.can_edit && !invalid && (
                <button
                  className="outline"
                  disabled={!live || busy}
                  onClick={() => {
                    write(ticket.body)
                    choose('edit')
                  }}
                >
                  {t('Edit draft', '編輯草稿')}
                </button>
              )}
            </>
          )}
        </div>
      )}
    </>
  )
}
