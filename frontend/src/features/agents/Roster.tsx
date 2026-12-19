import { useState } from 'react'
import { Plus, Search, ChevronRight } from 'lucide-react'
import { useApp } from '@/app/providers'
import { Avatar, Icon } from '@/shared/ui'
import { useText, useLabel, time } from '@/shared/i18n'
import type { Projection } from '../office/projectRun'
export function Roster({
  projection,
  selected,
  choose,
  create,
  list,
  run,
  started,
}: {
  projection: Projection
  selected: string
  choose: (id: string) => void
  create: () => void
  list: () => void
  run: string
  started: string
}) {
  const [query, setQuery] = useState('')
  const { agents, user } = useApp(),
    t = useText(),
    label = useLabel()
  const sorted = ['cam', 'muc', 'bong', 'com']
    .map((k) => agents.find((a) => a.id === k))
    .concat(agents.filter((a) => !['cam', 'muc', 'bong', 'com'].includes(a.id)))
  return (
    <div className="roster">
      <div className="row">
        <strong>{t('My agents', '我的代理')}</strong>
        <span className="spacer" />
        {user.role === 'maker' && (
          <Icon label={t('New agent', '新增代理')} onClick={create}>
            <Plus />
          </Icon>
        )}
      </div>
      <label className="search">
        <Search />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('Find an agent', '尋找代理')}
        />
      </label>
      <div className="agents">
        {sorted.map((a) => {
          if (!a) return null
          const d = projection.desks.find((d) => d.id === a.desk_id)!
          const match = (a.name + ' ' + label(a.spec.role)).toLowerCase().includes(query.toLowerCase())
          if (a.id !== selected && !match) return null
          return (
            <button
              key={a.id}
              className="agent"
              aria-pressed={a.id === selected}
              onClick={() => choose(a.id)}
            >
              <Avatar desk={d.id} />
              <span>
                <b>{a.name}</b>
                <small>{label(a.spec.role)}</small>
                <small className={'status ' + d.state}>
                  {!match
                    ? t('Outside filter', '篩選範圍外')
                    : !d.count
                      ? t('Ready', '就緒')
                      : d.count +
                        ' ' +
                        (d.state === 'pending'
                          ? t('pending', '待覆核')
                          : d.state === 'drafts'
                            ? t('drafts', '份草稿')
                            : t('in progress', '進行中'))}
                </small>
              </span>
              <ChevronRight className="mobile-only" />
            </button>
          )
        })}
      </div>
      <div className="run-info">
        <div className="eyebrow">{t('Active run', '執行中')}</div>
        <div className="row">
          <code>#{run.slice(0, 6)}</code>
          <span className="spacer" />
          <small>
            {projection.rows.length} {t('cases', '個案')}
          </small>
        </div>
        <small>{time(started)} HKT</small>
        <button className="outline" onClick={list}>
          {t('View case list', '查看個案清單')}
        </button>
      </div>
    </div>
  )
}
