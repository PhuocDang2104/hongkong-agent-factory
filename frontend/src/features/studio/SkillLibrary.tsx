import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, Check, ClipboardList, Copy, Download, FileInput,
  FileOutput, Layers, MessageSquare, Plus, Search, Trash2, Workflow, X,
} from 'lucide-react'
import { clean, describe, modules } from './composer'
import { building, download, starter, titleOf, type Session } from './factory'
import { type Choice } from './pipeline'
import { craftRecipe, recipePrompt, type Recipe } from './recipes'
import { description, glyphName, pickName, sameChoice, skillGroups, skillLimit, type SkillSet, type Tool } from './skillCatalog'
import { Glyph, SkillForm } from './SkillShelf'
import { skillIO } from './skillIO'
import type { Workshop } from './useWorkshop'
import { details, isVnpt } from './vnptSkills'
import { GraphToggle, KnowledgeGraph } from './KnowledgeGraph'
import { enterpriseEnabled } from './deployment'
import { EnterpriseSkills } from './EnterpriseSkills'
import './skill-library.css'

type Props = {
  work: Workshop
  search: string
  clear: () => void
  openQuery: () => void
  openCanvas: (id: string) => void
}
type Entry = Tool | Session
type View = { type: 'new' } | { type: 'detail'; item: Entry } | { type: 'set'; set?: SkillSet; skills: Choice[] }

function isApp(item: Entry): item is Session {
  return typeof item !== 'string' && 'versions' in item
}
function entryInfo(item: Entry) {
  if (isApp(item)) {
    const rev = item.versions.at(-1)!
    return {
      title: titleOf(item), icon: <Workflow />, detail: item.id === starter.id
        ? 'Turns social posts and RSS feeds into a daily industry brief.' : rev.request,
      io: item.id === starter.id ? ['X, Facebook and RSS', 'Daily brief'] : [describe(rev.spec), modules(rev.spec)],
      family: 'Workspace · v' + item.versions.length,
    }
  }
  const key = glyphName(item)
  const vnpt = isVnpt(key) ? details[key] : undefined
  return {
    title: pickName(item), icon: <Glyph skill={key} />,
    detail: typeof item === 'string' ? vnpt?.help ?? description(item) : description(item),
    io: skillIO(item), family: vnpt?.family,
  }
}

function Tile({ icon, title, family, detail, onClick }: {
  icon: ReactNode; title: string; family?: string; detail: string; onClick: () => void
}) {
  return (
    <button className="choose-tool" aria-label={title} aria-description={detail} onClick={onClick}>
      <span className="tile-head"><span className="tool-glyph">{icon}</span>
        {family && <small>{family}</small>}<ArrowUpRight /></span>
      <strong>{title}</strong><span className="tool-detail">{detail}</span>
    </button>
  )
}

function Detail({ item, work, saved, openQuery, openCanvas, addToSet, remove }: Pick<Props, 'work' | 'openQuery' | 'openCanvas'> & {
  item: Entry
  saved: () => void
  addToSet: (choice: Tool) => void
  remove: (item: Recipe) => void
}) {
  const app = isApp(item)
  const recipe = typeof item === 'string' || app ? undefined : item
  const { title, icon, family, detail, io } = entryInfo(item)
  const [name, rename] = useState(recipe?.name ?? title.slice(0, 43) + ' copy')
  const [request, edit] = useState(recipe ? recipePrompt(recipe) : '')
  const [error, warn] = useState('')
  const builtIn = typeof item === 'string' || (app && item.id === starter.id)
  const base = typeof item === 'string' ? item : recipe?.base
  function submit(copy: boolean) {
    try {
      if (isApp(item)) {
        work.refineTool(item, request, copy)
        openQuery()
        return
      }
      const target = copy && name.trim() === recipe?.name ? name.trim().slice(0, 43) + ' copy' : name.trim()
      if (!target) throw Error('Enter a skill name.')
      const steps = request.trim() ? craftRecipe(request, target).steps : []
      work.saveRecipe({ name: target, steps, base }, copy ? undefined : recipe)
      saved()
    } catch (e) { warn((e as Error).message) }
  }
  return (
    <>
      <div className="skill-lead">{icon}<strong>{family ?? (recipe ? 'My skills' : 'Built-in')}</strong></div>
      <p>{detail}</p>
      {isVnpt(base) && <small className="vnpt-note">Local preview · Sample data only</small>}
      <dl className="skill-io">
        <div><dt><FileInput /> Input</dt><dd>{io[0]}</dd></div>
        <ArrowRight />
        <div><dt><FileOutput /> Output</dt><dd>{io[1]}</dd></div>
      </dl>
      <div className="skill-actions">
        {isApp(item) ? <>
          <button className="primary" onClick={() => openCanvas(item.id)}><Workflow /> Open canvas</button>
          <button disabled={!builtIn && (building(item.versions.at(-1)) || !!item.versions.at(-1)?.error)}
            onClick={() => download(item.versions.at(-1)!.spec, item.id, item.versions.length)}><Download /> Download</button>
        </> : <>
          <button className="primary" onClick={() => { work.planSkills([item]); openQuery() }}>
            <MessageSquare /> Use in Query
          </button>
          <button onClick={() => addToSet(item)}><Layers /> Create skill set</button>
        </>}
      </div>
      <form className="skill-maker skill-adjust" onSubmit={e => { e.preventDefault(); submit(builtIn) }}>
        <label htmlFor="edit-skill"><MessageSquare /> Edit with Query</label>
        {!app && <input value={name} onChange={e => rename(e.target.value)} aria-label="Skill name" maxLength={48} />}
        <textarea id="edit-skill" rows={2} maxLength={app ? 700 : 420} value={request} onChange={e => edit(e.target.value)}
          placeholder={app ? 'Add a Notes field and enable CSV export' : 'Remove duplicates, then limit to 5'} />
        <small>{app ? 'Describe changes to fields, layout or export.' : base
          ? 'Apply rules after ' + pickName(base) + '. Leave blank for an unchanged copy.'
          : 'Combine filters, limits, sorting, case changes or email extraction.'}
          {' '}{builtIn ? 'The original stays unchanged.' : 'Existing versions and saved sets keep their copies.'}</small>
        {error && <p role="alert">{error}</p>}
        <div className="skill-actions">
          {recipe && <button type="button" className="delete-skill" aria-label="Delete skill" onClick={() => remove(recipe)}><Trash2 /></button>}
          <button type="button" onClick={() => submit(true)}><Copy /> Create a copy</button>
          {!builtIn && <button className="primary" disabled={!request.trim() && !base}>{app ? 'Build version' : 'Save changes'}</button>}
        </div>
      </form>
    </>
  )
}

function SetEditor({ work, set, initial, saved, openQuery, remove }: {
  work: Workshop; set?: SkillSet; initial: Choice[]; saved: () => void; openQuery: () => void; remove: (set: SkillSet) => void
}) {
  const [name, rename] = useState(set?.name ?? '')
  const [selection, select] = useState(initial)
  const [search, find] = useState('')
  const [error, warn] = useState('')
  function toggle(item: Choice) {
    const rest = selection.filter(other => !sameChoice(item, other))
    select(rest.length === selection.length ? [...rest, item] : rest)
  }
  function move(index: number, by: number) {
    const next = selection.slice()
    next.splice(index + by, 0, ...next.splice(index, 1))
    select(next)
  }
  const options = skillGroups(work.recipes, false, search).flatMap(g => g.items)
  return (
    <div className="skill-set">
      <input aria-label="Set name" maxLength={48} placeholder="Set name" value={name} onChange={e => rename(e.target.value)} />
      <div className="set-heading">Selected skills <span>{selection.length} / {skillLimit}</span></div>
      {selection.length ? <ol>{selection.map((item, i) => {
        const title = pickName(item)
        return <li key={i}>
          <Glyph skill={glyphName(item)} /><span>{title}</span>
          <button aria-label={'Move ' + title + ' up'} disabled={!i} onClick={() => move(i, -1)}><ArrowUp /></button>
          <button aria-label={'Move ' + title + ' down'} disabled={i === selection.length - 1} onClick={() => move(i, 1)}><ArrowDown /></button>
          <button aria-label={'Remove ' + title + ' from set'} onClick={() => toggle(item)}><X /></button>
        </li>
      })}</ol> : <p>Choose skills below. You can reorder them before saving.</p>}
      <label className="set-search"><Search />
        <input type="search" aria-label="Find skills for set" value={search} placeholder="Search skills" onChange={e => find(e.target.value)} />
      </label>
      <div className="set-choices">{options.map((item, i) => {
        const picked = selection.some(other => sameChoice(item, other))
        return <button key={i} aria-pressed={picked} aria-label={pickName(item)} onClick={() => toggle(item)}
          disabled={!picked && selection.length >= skillLimit}>
          <Glyph skill={glyphName(item)} /><span>{pickName(item)}</span>{picked && <Check />}
        </button>
      })}{!options.length && <p>No matching skills.</p>}</div>
      {error && <p role="alert">{error}</p>}
      <div className="skill-actions">
        {set && <button aria-label="Delete set" className="delete-skill" onClick={() => remove(set)}><Trash2 /></button>}
        <button disabled={!selection.length} onClick={() => { work.planSkills(selection); openQuery() }}>
          <MessageSquare /> Use in Query
        </button>
        <button className="primary" disabled={!selection.length || !name.trim()} onClick={() => {
          try { work.saveSet({ name: name.trim(), skills: selection }, set); saved() }
          catch (e) { warn((e as Error).message) }
        }}>{set ? 'Update set' : 'Save set'}</button>
      </div>
    </div>
  )
}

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

export function SkillLibrary({ work, openQuery, openCanvas, search, clear }: Props) {
  const [graph,toggle] = useState(false)
  const [group, filter] = useState('All')
  const [view, setView] = useState<View>()
  const [removing, remove] = useState<Recipe | SkillSet>()
  const [error, warn] = useState('')
  const groups = skillGroups(work.recipes, false, search)
  const matches = (text: string) => clean(text).includes(clean(search.trim()))
  const apps = work.sessions.filter(s => s.versions.length && matches(titleOf(s) + ' ' + s.versions.at(-1)!.request))
  const sets = work.skillSets.filter(s => matches(s.name + ' ' + s.skills.map(pickName).join(' ')))
  const showMine = group === 'All' || group === 'My skills'
  const visible = groups.map(({ name, items }) => ({
    name, items: name === 'My skills' ? [...items, ...apps] : items,
  })).filter(g => g.items.length && (group === 'All' || group === g.name))
  const close = () => { setView(undefined); remove(undefined); warn('') }
  function saved() { close(); clear(); filter('My skills') }
  function createSet(item?: Tool) { setView({ type: 'set', skills: item ? [item] : [] }) }
  function confirmDelete(item: Recipe | SkillSet) {
    try {
      if ('skills' in item) work.saveSet(undefined, item)
      else work.forget(item)
      close()
    } catch (e) { warn((e as Error).message) }
  }
  return (
    <section className="workspace skill-library" aria-label="Skills/Tools workspace">
      <div className="work-tools">
        <h2>Skills/Tools</h2>
        <GraphToggle enabled={graph} switchTo={() => toggle(!graph)}/>
        <button className="primary" onClick={() => setView({ type: 'new' })}><Plus /> Create skill</button>
        <button className="new-set" onClick={() => createSet()}><Layers /> Create skill set</button>
      </div>
      {graph ? <KnowledgeGraph filter={search}/> : <div className="skill-browser work-scroll">
        <div className="skill-categories" role="group" aria-label="Skill categories">
          {['All', ...groups.map(g => g.name)].map(label => (
            <button key={label} aria-pressed={label === group} onClick={() => filter(label)}>{label}</button>
          ))}
        </div>
        {enterpriseEnabled && group==='All' && <EnterpriseSkills filter={search}/>}
        {showMine && sets.length > 0 && <section aria-label="Saved skill sets">
          <h3>Skill sets <span>{sets.length}</span></h3>
          <div className="tool-options">
            {sets.map(set => <Tile key={set.name} title={set.name} icon={<ClipboardList />}
              family={set.skills.length + ' skills'} detail={set.skills.map(pickName).join(' → ')}
              onClick={() => setView({ type: 'set', set, skills: set.skills })} />)}
          </div>
        </section>}
        {!visible.length && !(showMine && sets.length) && <p role="status">No matching skills. Try another name or category.</p>}
        {visible.map(({ name, items }) => (
          <section key={name} aria-label={name}>
            <h3>{name === 'VNPT' && <img width="24" height="24" src="/vnpt-ai.svg#symbol" alt="" />}{name} <span>{items.length}</span></h3>
            {name === 'VNPT' && <p className="vnpt-note" lang="vi">
              Mô phỏng tại trình duyệt · Dùng dữ liệu mẫu. SmartBot chỉ xem trước tin nhắn, chưa gửi ra kênh thật.
            </p>}
            <div className="tool-options">
              {items.map((item, i) => <Tile key={i} {...entryInfo(item)} onClick={() => setView({ type: 'detail', item })} />)}
            </div>
          </section>
        ))}
      </div>}
      {view?.type === 'new' && <LibraryDialog title="Create skill" dismiss={close}>
        <SkillForm work={work} preview submit="Save skill" saved={saved} />
      </LibraryDialog>}
      {view?.type === 'detail' && <LibraryDialog title={entryInfo(view.item).title} dismiss={close}>
        <Detail item={view.item} work={work} saved={saved} openQuery={openQuery} openCanvas={openCanvas}
          addToSet={createSet} remove={remove} />
      </LibraryDialog>}
      {view?.type === 'set' && <LibraryDialog title={view.set ? 'Edit skill set' : 'Create skill set'} dismiss={close}>
        <SetEditor work={work} initial={view.skills} set={view.set} saved={saved} openQuery={openQuery} remove={remove} />
      </LibraryDialog>}
      {removing && <LibraryDialog title={'skills' in removing ? 'Delete set' : 'Delete skill'}
        dismiss={() => { remove(undefined); warn('') }}>
        <p>Remove “{removing.name}” from the library? Workflows and other saved sets keep their copies.</p>
        {error && <p role="alert">{error}</p>}
        <div className="skill-actions">
          <button onClick={() => { remove(undefined); warn('') }}>Cancel</button>
          <button className="primary confirm-delete" onClick={() => confirmDelete(removing)}>Delete</button>
        </div>
      </LibraryDialog>}
    </section>
  )
}
