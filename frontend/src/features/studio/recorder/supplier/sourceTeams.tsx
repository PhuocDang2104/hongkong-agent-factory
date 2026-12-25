import { useState } from 'react'
import { ArrowUpRight, Bookmark, ChevronDown, FileText, Files, MessageSquareText, Pin, Users } from 'lucide-react'
import { useLanguage } from '../../language'
import { firstId, nextId, type SourceProps } from './types'
import { Back, Empty, matches, SourceSearch, Viewer, type RecordRow } from './sourceCommon'

function Avatar({name}: {name:string}) {
  return <b aria-hidden className="ss-t-avatar" data-user={name}>
    {name.split(' ').map(word => word[0]).join('').slice(0, 2)}
  </b>
}

type Pane = 'posts' | 'files' | 'saved'

export function Teams({rows, selected, detail, open, back, visit}: SourceProps) {
  const {t} = useLanguage()
  const [query, search] = useState('')
  const [pane, setPane] = useState<Pane>('posts')
  const [saved, save] = useState<string[]>([])
  const primary = rows.find(row => row.id === firstId)
  const second = rows.find(row => row.id === nextId)
  const pair = primary && second ? [primary, second] : []
  const others = rows.filter(row => !pair.includes(row) && row.thread)
  const posts = [...(pair.length ? [pair] : []), ...others.map(row => [row])]
  const active = rows.find(row => row.id === selected)
  const subject = t('Kiểm tra trước khi trình ký', 'Pre-signing checks')
  const greeting = t('An ơi,', 'Hi An,')
  const opening = t('bên mình vẫn đang chờ bổ sung bằng chứng bảo mật cho hợp đồng bảo trì',
    'we’re still waiting for security evidence for the maintenance agreement')
  const expansion = t('Hợp đồng mở rộng', 'The expansion agreement')
  const closing = t('đã qua thẩm định rồi. Em kiểm tra giúp chị xem hợp đồng nào trình ký được nhé.',
    'has cleared Risk. Can you check which agreement we can submit for signature?')
  const tabs = [
    ['posts', Users, t('Bài đăng', 'Posts')],
    ['files', Files, t('Tệp', 'Files')],
    ['saved', Bookmark, t('Đã lưu', 'Saved')],
  ] as const
  function switchPane(next: Pane) {
    setPane(next)
    search('')
    if (detail) back()
  }
  function show(row: RecordRow) {
    open(row.id)
  }
  function reference(row: RecordRow) {
    return <button className="ss-t-ref" data-pick={detail ? undefined : row.id}
      aria-current={detail && selected === row.id ? 'true' : undefined}
      onClick={() => show(row)}>{row.id}</button>
  }
  const channel = 'Procurement × Risk'
  const visible = detail && active ? [posts.find(group => group.includes(active)) ?? [active]] :
    posts.filter(group => (pane !== 'saved' || saved.includes(group[0].id)) &&
      matches(query, group[0], ...group.flatMap(row => [row.id, row.ownerName, row.owner, row.title, row.thread]),
        ...(group === pair ? [subject, greeting, opening, expansion, closing, '08:00'] : [])))
  const files = rows.filter(row => matches(query, row))
  const current = detail ? 'posts' : pane
  return <div className="ss-teams">
    <div className="ss-t-top">
      <strong><i className="ss-waffle"/>Microsoft Teams</strong>
      <SourceSearch value={query} label={t('Tìm trong kênh', 'Search this channel')}
        onChange={text => {search(text); if (detail) back()}}/>
      <Viewer/>
    </div>
    <nav className="ss-t-rail" aria-label="Microsoft Teams">
      {tabs.map(([id, Icon, name]) =>
        <button key={id} aria-pressed={id === current} onClick={() => switchPane(id)}>
          <Icon/>{id === 'posts' ? 'Teams' : name}
        </button>)}
    </nav>
    <aside className="ss-t-list">
      <h2>Teams</h2>
      <div><ChevronDown/><b className="ss-t-group">P</b>Procurement</div>
      <button aria-current="page" onClick={() => switchPane('posts')}>{channel}</button>
      <h3><MessageSquareText/>{t('Thảo luận gần đây', 'Recent threads')}</h3>
      {posts.map(group => <button key={group[0].id} aria-pressed={detail && group.some(row => row.id === selected)}
        onClick={() => show(group[0])}>
        <Avatar name={group[0].ownerName}/>
        <span>{group[0].supplier}<small>{group.map(row => row.id).join(' · ')}</small></span>
      </button>)}
    </aside>
    <section className="ss-t-feed">
      <div className="ss-t-head">
        {detail ? <Back label={channel} back={back}/> : <>
          <strong><b className="ss-t-group">P</b>{channel}</strong>
          {tabs.map(([id,, name]) => <button aria-pressed={id === pane} key={id}
            onClick={() => switchPane(id)}>{name}</button>)}
        </>}
      </div>
      <div key={detail ? selected : current} className="ss-t-scroll">
        {current === 'files' ? <>
          {files.map(row => <button className="ss-t-file" key={row.id} onClick={() => visit('ariba', row.id)}>
            <FileText/><span>{row.id} · {row.title}<small>{row.supplier} · SAP Ariba</small></span><ArrowUpRight/>
          </button>)}
          {!files.length && <Empty reset={() => search('')}/>}
        </> : <>
          {visible.map(group => {
            const [first, other] = group
            const pinned = group === pair
            const marked = saved.includes(first.id)
            const saveLabel = marked ? t('Bỏ lưu bài đăng', 'Unsave post') : t('Lưu bài đăng', 'Save post')
            return <article key={first.id} className="ss-t-post">
              <div className="ss-t-author">
                <Avatar name={first.ownerName}/>
                <div><strong>{first.ownerName}</strong>
                  <small>{first.owner.split(' · ').at(-1)}{pinned && ' · 08:00'}</small>
                </div>
                {pinned && <span><Pin/>{t('Đã ghim', 'Pinned')}</span>}
                <button aria-label={saveLabel} title={saveLabel} aria-pressed={marked}
                  onClick={() => save(marked ? saved.filter(id => id !== first.id) : [...saved, first.id])}>
                  <Bookmark fill={marked ? 'currentColor' : 'none'}/>
                </button>
              </div>
              <h3>{first.supplier} · {pinned ? subject : first.title}</h3>
              {pinned ? <p>
                <strong>{greeting}</strong> {opening} {reference(first)}. {expansion} {reference(other)} {closing}
              </p> : <p>{reference(first)} · {first.thread || t('Chưa có tin nhắn.', 'No messages yet.')}</p>}
              {detail && active ? <div className="ss-t-thread">
                <strong>{t('Thảo luận về', 'Thread for')} {active.id}</strong>
                {pinned && <div><Avatar name={active.ownerName}/>
                  <p><b>{active.ownerName}</b>{active.thread}</p>
                </div>}
                <button className="ss-t-file" data-fact onClick={() => visit('ariba', active.id)}>
                  <FileText/><span>{active.id} · {active.title}<small>{t('Mở trong SAP Ariba', 'Open in SAP Ariba')}</small></span><ArrowUpRight/>
                </button>
              </div> : <button className="ss-t-open" onClick={() => show(first)}>
                <MessageSquareText/>{t('Xem thảo luận', 'View thread')}
              </button>}
            </article>
          })}
          {!visible.length && (current === 'saved' && !saved.length
            ? <p className="ss-empty">{t('Chưa có bài đăng đã lưu.', 'No saved posts yet.')}</p>
            : <Empty reset={() => switchPane('posts')}/>)}
        </>}
      </div>
    </section>
  </div>
}
