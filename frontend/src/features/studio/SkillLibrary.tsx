import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowUp, Check, ClipboardList, MessageSquare, Pencil, Plus, Search, Trash2, X } from 'lucide-react'
import type { Choice } from './pipeline'
import { describeRecipe, type Recipe } from './recipes'
import { description, glyphName, pickName, sameChoice, skillGroups, skillLimit, type SkillSet } from './skillCatalog'
import { Glyph, SkillForm } from './SkillShelf'
import type { Workshop } from './useWorkshop'
import { details, isVnpt } from './vnptSkills'
import './skill-library.css'

function LibraryDialog({ title, dismiss, children }: {
  title: string
  dismiss: () => void
  children: ReactNode
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    return () => panel.close()
  }, [])
  return (
    <dialog ref={dialog} aria-label={title} className="library-dialog" onKeyDown={e => e.stopPropagation()}
      onCancel={e => { e.preventDefault(); dismiss() }}>
      <div className="row">
        <h2>{title}</h2>
        <button className="icon" aria-label="Close dialog" onClick={dismiss}><X /></button>
      </div>
      {children}
    </dialog>
  )
}

export function SkillLibrary({ work, openQuery, tools }: { work: Workshop; openQuery: () => void; tools: ReactNode }) {
  const [showTools, switchView] = useState(false)
  const [group, filter] = useState('All')
  const [search, find] = useState('')
  const [editing, edit] = useState<Recipe | 'new'>()
  const [removing, remove] = useState<Recipe | SkillSet>()
  const [loaded, load] = useState<SkillSet>()
  const [name, rename] = useState('')
  const [selection, select] = useState<Choice[]>(work.nextSkills)
  const [review, showSet] = useState(false)
  const [notice, notify] = useState('')
  const [error, warn] = useState('')
  const groups = skillGroups(work.recipes, false, search)
  const visible = groups.filter(g => g.items.length && (group === 'All' || group === g.name))

  function update(items: Choice[]) {
    select(items)
    notify('')
    warn('')
  }
  function toggle(item: Choice) {
    const rest = selection.filter(other => !sameChoice(item, other))
    update(rest.length === selection.length ? [...rest, item] : rest)
  }
  function move(index: number, by: number) {
    const next = selection.slice()
    next.splice(index + by, 0, ...next.splice(index, 1))
    update(next)
  }
  function switchSet(set?: SkillSet) {
    load(set)
    rename(set?.name ?? '')
    update(set?.skills ?? [])
  }
  function saveSet() {
    try {
      const next = { name: name.trim(), skills: selection }
      work.saveSet(next, loaded)
      switchSet(next)
      notify('Set saved in this browser.')
    } catch (e) { warn((e as Error).message) }
  }
  function confirmDelete(item: Recipe | SkillSet) {
    try {
      if ('skills' in item) {
        work.saveSet(undefined, item)
        switchSet()
      } else {
        work.forget(item)
        if (!loaded) update(selection.filter(other => !sameChoice(item, other)))
      }
      remove(undefined)
      warn('')
    } catch (e) { warn((e as Error).message) }
  }

  return (
    <section className="workspace skill-library" aria-label="Skills/Tools workspace" data-review={review}>
      <div className="work-tools">
        <h2>Skills/Tools</h2>
        <div role="group" aria-label="Library views" className="switch-mode library-views">
          <button aria-pressed={!showTools} onClick={() => switchView(false)}>Skills</button>
          <button aria-pressed={showTools} onClick={() => switchView(true)}>My tools</button>
        </div>
        {!showTools && <>
          <button className="set-toggle" aria-pressed={review} onClick={() => showSet(!review)}>
            <ClipboardList />{review ? 'Browse' : 'Set · ' + selection.length}
          </button>
          <button className="primary" aria-label="Create skill" onClick={() => edit('new')}>
            <Plus />Create skill
          </button>
        </>}
      </div>
      {showTools ? <div className="work-scroll">{tools}</div> : <div className="skill-library-body">
        <div className="skill-browser">
          <label className="tool-search">
            <Search />
            <input type="search" aria-label="Search skills and tools" placeholder="Search by name or function"
              value={search} onChange={e => find(e.target.value)} />
          </label>
          <div className="skill-categories" role="group" aria-label="Skill categories">
            {['All', ...groups.map(g => g.name)].map(label => (
              <button key={label} aria-pressed={label === group} onClick={() => filter(label)}>{label}</button>
            ))}
          </div>
          {visible.length === 0 && <p className="skill-empty" role="status">
            {!search && group === 'My skills' ? 'Choose Create skill to save your first set of rules.' :
              'No matching skills. Try another keyword or category.'}
          </p>}
          {visible.map(({ name, items }) => (
            <section key={name} aria-label={name}>
              <h3>{name === 'VNPT' && <img width="24" height="24" src="/vnpt-ai.svg#symbol" alt="" />}{name} <span>{items.length}</span></h3>
              {name === 'VNPT' && <p className="vnpt-note" lang="vi">
                Mô phỏng tại trình duyệt · Dùng dữ liệu mẫu. SmartBot chỉ xem trước tin nhắn, chưa gửi ra kênh thật.
              </p>}
              <div className="tool-options">
                {items.map(item => {
                  const picked = selection.some(other => sameChoice(item, other))
                  const title = pickName(item)
                  return (
                    <article key={title} data-selected={picked}>
                      <button className="choose-tool" aria-pressed={picked} aria-label={title}
                        aria-description={description(item)} onClick={() => toggle(item)}
                        disabled={!picked && selection.length >= skillLimit}>
                        <span className="tool-glyph"><Glyph skill={glyphName(item)} /></span>
                        <strong>{title}</strong>
                        {picked ? <Check /> : <Plus />}
                        {isVnpt(item) ? <span className="tool-detail" lang="vi">
                          <span className="vnpt-family">{details[item].family}</span>{details[item].help}
                        </span> : <span className="tool-detail">{description(item)}</span>}
                      </button>
                      {typeof item !== 'string' && (
                        <div className="edit-tool">
                          <button aria-label={'Edit ' + title} onClick={() => edit(item)}><Pencil /> Edit</button>
                          <button aria-label={'Delete ' + title} onClick={() => { warn(''); remove(item) }}>
                            <Trash2 /> Delete
                          </button>
                        </div>
                      )}
                    </article>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
        <aside className="skill-set" aria-label="Skill set">
          <div className="row">
            <h3>Skill set</h3>
            <span aria-live="polite">{selection.length} / {skillLimit}</span>
          </div>
          <select aria-label="Saved skill sets" value={loaded?.name ?? ''}
            onChange={e => switchSet(work.skillSets.find(set => set.name === e.target.value))}>
            <option value="">New set</option>
            {work.skillSets.map(set => <option key={set.name}>{set.name}</option>)}
          </select>
          {selection.length ? (
            <ol>
              {selection.map((item, i) => {
                const title = pickName(item)
                return (
                  <li key={i}>
                    <Glyph skill={glyphName(item)} />
                    <span>{title}
                      {typeof item !== 'string' && <small>{describeRecipe(item)}</small>}
                    </span>
                    <button aria-label={'Move ' + title + ' up'} disabled={!i} onClick={() => move(i, -1)}>
                      <ArrowUp />
                    </button>
                    <button aria-label={'Move ' + title + ' down'} disabled={i === selection.length - 1}
                      onClick={() => move(i, 1)}><ArrowDown /></button>
                    <button aria-label={'Remove ' + title + ' from set'} onClick={() => toggle(item)}><X /></button>
                  </li>
                )
              })}
            </ol>
          ) : (
            <p className="skill-empty">Select skills to combine them for your next build. Save a named set to reuse it later.</p>
          )}
          <form onSubmit={e => { e.preventDefault(); saveSet() }}>
            <input aria-label="Set name" maxLength={48} placeholder="Set name" value={name}
              onChange={e => { rename(e.target.value); notify(''); warn('') }} />
            <button className="save-set" disabled={!selection.length || !name.trim()}>
              {loaded ? 'Update set' : 'Save set'}
            </button>
            {loaded && <button type="button" aria-label="Delete set" title="Delete set"
              onClick={() => { warn(''); remove(loaded) }}><Trash2 /></button>}
          </form>
          {notice && <p role="status">{notice}</p>}
          {!removing && error && <p role="alert">{error}</p>}
          <button className="primary" disabled={!selection.length} onClick={() => {
            work.planSkills(selection)
            openQuery()
          }}><MessageSquare /> Use in Query</button>
        </aside>
      </div>}
      {editing && <LibraryDialog title={editing === 'new' ? 'Create skill' : 'Edit skill'} dismiss={() => edit(undefined)}>
        <SkillForm work={work} preview previous={editing === 'new' ? undefined : editing}
          submit={editing === 'new' ? 'Save skill' : 'Save changes'} saved={recipe => {
            if (editing !== 'new' && !loaded) {
              update(selection.map(item => sameChoice(item, editing) ? recipe : item))
            }
            edit(undefined)
            find('')
            filter('My skills')
            showSet(false)
          }} />
      </LibraryDialog>}
      {removing && <LibraryDialog title={'skills' in removing ? 'Delete set' : 'Delete skill'}
        dismiss={() => { remove(undefined); warn('') }}>
        <p>Remove “{removing.name}” from the library? Workflows and other saved sets keep their copies.</p>
        {error && <p role="alert">{error}</p>}
        <div className="row">
          <button className="light-button" onClick={() => { remove(undefined); warn('') }}>Cancel</button>
          <button className="primary confirm-delete" onClick={() => confirmDelete(removing)}>Delete</button>
        </div>
      </LibraryDialog>}
    </section>
  )
}
