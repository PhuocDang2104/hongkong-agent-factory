import { useState, useEffect } from 'react'
import { api, type Agent, type Log } from '@/shared/api/client'
import { useApp } from '@/app/providers'
import { Avatar, Head, Notice } from '@/shared/ui'
import { useLabel, useText, time } from '@/shared/i18n'
export function AgentProfile({
  id,
  close,
  ask,
  events,
}: {
  id: string
  close: () => void
  ask: () => void
  events: Log[]
}) {
  const { user, reload } = useApp(),
    t = useText(),
    label = useLabel()
  const [agent, set] = useState<Agent>(),
    [tab, tabTo] = useState(0),
    [error, fail] = useState(''),
    [hours, limit] = useState(1)
  const load = () => {
    api<Agent>('/agents/' + id)
      .then(set)
      .catch((e) => fail(e.message))
  }
  useEffect(load, [id])
  const offer = agent?.offer
  const responsibility: Record<string, [string, string]> = {
    cam: [t('Due cases', '到期個案'), t('Case snapshot', '個案快照')],
    muc: [t('Document references', '文件索引'), t('Document checklist', '文件清單')],
    bong: [t('Missing fields', '欠缺欄位'), t('Reminder draft', '提示草稿')],
    com: [t('Checklist and draft', '清單及草稿'), t('Review request', '覆核申請')],
  }
  const [input, output] = responsibility[id] ?? [t('Column headings', '欄位名稱'), t('Field mapping', '欄位對應')]
  async function decide(decision: string) {
    try {
      await api('/offers/' + offer!.id + '/decisions', { decision, hours })
      load()
      reload()
    } catch (e) {
      fail(String(e))
    }
  }
  return (
    <>
      <Head title={t('My agents', '我的代理')} back={close} />
      {error && <Notice error={error} retry={load} />}
      {agent && (
        <div className="pad scroll">
          <div className="row">
            <Avatar desk={agent.desk_id} />
            <div>
              <h2>{agent.name}</h2>
              <small>{label(agent.spec.role)} · Trade Ops</small>
            </div>
            <span className="spacer" />
            <button className="outline" onClick={ask}>
              {t('Ask', '提問')}
            </button>
          </div>
          <div className="tabs">
            {[t('Overview', '總覽'), t('Skills', '技能'), t('Access', '權限'), t('Activity', '記錄')].map(
              (name, i) => (
                <button key={name} aria-pressed={tab === i} onClick={() => tabTo(i)}>
                  {name}
                </button>
              ),
            )}
          </div>
          {!tab && (
            <>
              <h3>{t('Responsible team', '負責團隊')}</h3>
              <p>
                {agent.spec.owner} · {agent.desk_id}
              </p>
              <small>
                {t('Created by', '建立者')} {agent.creator} · v{agent.version}
              </small>
              <section>
                <h4>{t('Input', '輸入')}</h4>
                <p>{input}</p>
                <h4>{t('Work product', '工作成果')}</h4>
                <p>{output}</p>
                <small>{t('Memory is limited to the current case run.', '記憶只限本次個案執行。')}</small>
              </section>
            </>
          )}
          {(tab === 1 || tab === 2) && (
            <>
              <h3>
                {label(agent.spec.role)} · v{agent.version}
              </h3>
              {agent.spec.tools.map((tool) => (
                <p key={tool}>
                  <code>{tool}</code>
                </p>
              ))}
              <p>{t('Assigned cases only. No send access.', '只限獲派的個案，無權發送。')}</p>
              <small>{t('Stop after 30 seconds or one retry', '30 秒或一次重試後停止')}</small>
              {offer && (
                <section>
                  <h3>{t('Normalize headers', '統一欄位名稱')}</h3>
                  <p>
                    {t(
                      'Map bilingual invoice and amount headers. One batch, no model fee. Unknown columns stop for manual review.',
                      '統一雙語發票和金額欄位。只處理一批，無模型費用。未知欄位轉人工覆核。',
                    )}
                  </p>
                  <p><code>{offer.scope} · {label(offer.status)}</code></p>
                  {offer.expires_at && <p>{time(offer.expires_at)} HKT</p>}
                  {user.role === 'data_owner' && offer.status === 'PENDING' && (
                    <>
                      <label className="row grant-duration">
                        {t('Access duration in hours', '存取時數')}{' '}
                        <input
                          min={1}
                          max={8}
                          value={hours}
                          type="number"
                          onChange={(e) => limit(Number(e.target.value))}
                        />
                      </label>
                      <div className="row">
                        <button onClick={() => decide('reject')}>{t('Reject', '拒絕')}</button>
                        <button className="primary" onClick={() => decide('approve')}>
                          {t('Grant access', '批准權限')}
                        </button>
                      </div>
                    </>
                  )}
                  {user.role === 'data_owner' && offer.status === 'ACTIVE' && (
                    <button onClick={() => decide('revoke')}>{t('Revoke', '撤銷')}</button>
                  )}
                </section>
              )}
            </>
          )}
          {tab === 3 &&
            events
              .filter((e) => [e.data.from_desk, e.data.to_desk].includes(agent.desk_id))
              .map((e) => (
                <p key={e.seq}>
                  <code>{e.data.case_ref}</code> {label(e.kind)}
                </p>
              ))}
        </div>
      )}
    </>
  )
}
export function NewAgent({ close, created }: { close: () => void; created: (id: string) => void }) {
  const { reload } = useApp(),
    t = useText()
  const [name, set] = useState(''),
    [desk, choose] = useState('desk.bong'),
    [error, fail] = useState('')
  return (
    <>
      <Head title={t('New agent', '新增代理')} back={close} />
      <form
        className="pad form"
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            const a = await api<Agent>('/agents', { name, desk_id: desk })
            reload()
            created(a.id)
          } catch (e) {
            fail(String(e))
          }
        }}
      >
        <label>
          {t('Agent name', '代理名稱')}
          <input required value={name} onChange={(e) => set(e.target.value)} />
        </label>
        <label>
          {t('Desk', '工作台')}
          <select value={desk} onChange={(e) => choose(e.target.value)}>
            {['cam', 'muc', 'bong', 'com'].map((d) => (
              <option key={d}>desk.{d}</option>
            ))}
          </select>
        </label>
        <h3>{t('Normalize headers', '統一欄位名稱')}</h3>
        <p>
          {t(
            'Request read access for bilingual column names only. A data owner must approve the offer.',
            '僅申請讀取雙語欄位名稱。需要資料擁有者批准。',
          )}
        </p>
        <button className="primary">{t('Create and request access', '建立並申請權限')}</button>
        {error && <Notice error={error} />}
      </form>
    </>
  )
}
