import { systemCopy } from './systemCopy'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { dismissDialog } from './factoryMotion'
import {
  ArrowDown, ArrowRight, ArrowUp, ArrowUpRight, Check, ClipboardList, Copy, FileInput,
  FileOutput, Layers, MessageSquare, Plus, Search, Trash2, X,
} from 'lucide-react'
import { clean } from './composer'
import { type Choice } from './pipeline'
import { craftRecipe, recipePrompt, type Recipe } from './recipes'
import {
  description, glyphName, groupLabel, pickName, sameChoice, skillFamily, skillGroups, skillLimit, vnptNote,
  type SkillSet, type Tool,
} from './skillCatalog'
import { Glyph, SkillForm } from './SkillShelf'
import { skillIO } from './skillIO'
import type { Workshop } from './useWorkshop'
import { isVnpt } from './vnptSkills'
import { useLanguage } from './language'
import { enterpriseEnabled } from './deployment'
import { EnterpriseSkills } from './EnterpriseSkills'
import { RagPreview } from './RagPreview'
import './skill-library.css'

type Props = {
  work: Workshop
  search: string
  clear: () => void
  openQuery: () => void
}
type View = { type: 'new' } | { type: 'detail'; item: Tool } | { type: 'set'; set?: SkillSet; skills: Choice[] }

function entryInfo(item: Tool, vi: boolean, expanded = false) {
  const key = glyphName(item)
  return {
    title: pickName(item, vi), icon: <Glyph skill={key} />,
    detail: description(item, vi), io: skillIO(item, vi),
    family: expanded && isVnpt(key) ? skillFamily(key, vi) : undefined,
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

function Detail({ item, work, saved, openQuery, addToSet, remove }: Pick<Props, 'work' | 'openQuery'> & {
  item: Tool
  saved: () => void
  addToSet: (choice: Tool) => void
  remove: (item: Recipe) => void
}) {
  const { vi, t } = useLanguage()
  const recipe = typeof item === 'string' ? undefined : item
  const { title, icon, family, detail, io } = entryInfo(item, vi, true)
  const copyName = (original: string) => vi ? 'Bản sao ' + original.slice(0, 40) : original.slice(0, 43) + ' copy'
  const [name, rename] = useState(recipe?.name ?? copyName(title))
  const [request, edit] = useState(recipe ? recipePrompt(recipe) : '')
  const [error, warn] = useState('')
  const base = typeof item === 'string' ? item : recipe?.base
  function submit(copy: boolean) {
    try {
      const target = copy && name.trim() === recipe?.name ? copyName(name.trim()) : name.trim()
      if (!target) throw Error(t('Nhập tên kỹ năng.', 'Enter a skill name.'))
      const steps = request.trim() ? craftRecipe(request, target).steps : []
      work.saveRecipe({ name: target, steps, base }, copy ? undefined : recipe)
      saved()
    } catch (e) { warn((e as Error).message) }
  }
  return (
    <>
      <div className="skill-lead">{icon}<strong>{family ?? (recipe ? t('Kỹ năng tùy chỉnh', 'Custom skill') : t('Có sẵn', 'Built-in'))}</strong></div>
      <p>{detail}</p>
      {isVnpt(base) && <small className="vnpt-note">{t('Xem trước với dữ liệu mẫu', 'Local preview · Sample data only')}</small>}
      <dl className="skill-io">
        <div><dt><FileInput /> {t('Đầu vào', 'Input')}</dt><dd>{io[0]}</dd></div>
        <ArrowRight />
        <div><dt><FileOutput /> {t('Đầu ra', 'Output')}</dt><dd>{io[1]}</dd></div>
      </dl>
      {item === 'smartbotRag' && <RagPreview policies={work.bank?.policies} />}
      <div className="skill-actions">
        <button className="primary" onClick={() => { work.planSkills([item]); openQuery() }}>
          <MessageSquare /> {t('Dùng trong Query', 'Use in Query')}
        </button>
        <button onClick={() => addToSet(item)}><Layers /> {t('Tạo bộ kỹ năng', 'Create skill set')}</button>
      </div>
      <form className="skill-maker skill-adjust" onSubmit={e => { e.preventDefault(); submit(!recipe) }}>
        <label htmlFor="edit-skill"><MessageSquare /> {t('Chỉnh sửa trong Query', 'Edit with Query')}</label>
        <input value={name} onChange={e => rename(e.target.value)} aria-label={t('Tên kỹ năng', 'Skill name')} maxLength={48} />
        <textarea id="edit-skill" rows={2} maxLength={420} value={request} onChange={e => edit(e.target.value)}
          placeholder={t('Xóa trùng, lấy 5 dòng', 'Remove duplicates, then limit to 5')} />
        <small>{base
          ? t('Áp dụng quy tắc sau bước ' + pickName(base, true) + '. Để trống nếu muốn sao chép nguyên bản.',
            'Apply rules after ' + pickName(base) + '. Leave blank for an unchanged copy.')
          : t('Kết hợp lọc, giới hạn, sắp xếp, đổi kiểu chữ hoặc trích xuất email.', 'Combine filters, limits, sorting, case changes or email extraction.')}
          {' '}{!recipe ? t('Bản gốc không thay đổi.', 'The original stays unchanged.')
            : t('Thay đổi này không ảnh hưởng đến các phiên bản và bộ kỹ năng đã lưu.', 'Existing versions and saved sets keep their copies.')}</small>
        {error && <p role="alert">{systemCopy(error, vi)}</p>}
        <div className="skill-actions">
          {recipe && <button type="button" className="delete-skill" aria-label={t('Xóa kỹ năng', 'Delete skill')} onClick={() => remove(recipe)}><Trash2 /></button>}
          <button type="button" onClick={() => submit(true)}><Copy /> {t('Tạo bản sao', 'Create a copy')}</button>
          {recipe && <button className="primary" disabled={!request.trim() && !base}>{t('Lưu thay đổi', 'Save changes')}</button>}
        </div>
      </form>
    </>
  )
}

function SetEditor({ work, set, initial, saved, openQuery, remove }: {
  work: Workshop; set?: SkillSet; initial: Choice[]; saved: () => void; openQuery: () => void; remove: (set: SkillSet) => void
}) {
  const { vi, t } = useLanguage()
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
      <input aria-label={t('Tên bộ kỹ năng', 'Set name')} maxLength={48} placeholder={t('Tên bộ kỹ năng', 'Set name')} value={name} onChange={e => rename(e.target.value)} />
      <div className="set-heading">{t('Kỹ năng đã chọn', 'Selected skills')} <span>{selection.length} / {skillLimit}</span></div>
      {selection.length ? <ol>{selection.map((item, i) => {
        const title = pickName(item, vi)
        return <li key={i}>
          <Glyph skill={glyphName(item)} /><span>{title}</span>
          <button aria-label={t('Đưa ' + title + ' lên', 'Move ' + title + ' up')} disabled={!i} onClick={() => move(i, -1)}><ArrowUp /></button>
          <button aria-label={t('Đưa ' + title + ' xuống', 'Move ' + title + ' down')} disabled={i === selection.length - 1} onClick={() => move(i, 1)}><ArrowDown /></button>
          <button aria-label={t('Bỏ ' + title + ' khỏi bộ', 'Remove ' + title + ' from set')} onClick={() => toggle(item)}><X /></button>
        </li>
      })}</ol> : <p>{t('Chọn kỹ năng bên dưới. Bạn có thể đổi thứ tự trước khi lưu.', 'Choose skills below. You can reorder them before saving.')}</p>}
      <label className="set-search"><Search />
        <input type="search" aria-label={t('Tìm kỹ năng cho bộ', 'Find skills for set')} value={search} placeholder={t('Tìm kỹ năng', 'Search skills')} onChange={e => find(e.target.value)} />
      </label>
      <div className="set-choices">{options.map((item, i) => {
        const picked = selection.some(other => sameChoice(item, other))
        const title = pickName(item, vi)
        return <button key={i} aria-pressed={picked} aria-label={title} onClick={() => toggle(item)}
          disabled={!picked && selection.length >= skillLimit}>
          <Glyph skill={glyphName(item)} /><span>{title}</span>{picked && <Check />}
        </button>
      })}{!options.length && <p>{t('Không tìm thấy kỹ năng.', 'No matching skills.')}</p>}</div>
      {error && <p role="alert">{systemCopy(error, vi)}</p>}
      <div className="skill-actions">
        {set && <button aria-label={t('Xóa bộ kỹ năng', 'Delete set')} className="delete-skill" onClick={() => remove(set)}><Trash2 /></button>}
        <button disabled={!selection.length} onClick={() => { work.planSkills(selection); openQuery() }}>
          <MessageSquare /> {t('Dùng trong Query', 'Use in Query')}
        </button>
        <button className="primary" disabled={!selection.length || !name.trim()} onClick={() => {
          try { work.saveSet({ name: name.trim(), skills: selection }, set); saved() }
          catch (e) { warn((e as Error).message) }
        }}>{set ? t('Cập nhật bộ', 'Update set') : t('Lưu bộ', 'Save set')}</button>
      </div>
    </div>
  )
}

function LibraryDialog({ title, dismiss, children }: {
  title: string
  dismiss: () => void
  children: ReactNode
}) {
  const { t } = useLanguage()
  const dialog = useRef<HTMLDialogElement>(null)
  const close = () => dismissDialog(dialog.current, dismiss)
  useEffect(() => {
    const panel = dialog.current!
    panel.showModal()
    return () => panel.close()
  }, [])
  return (
    <dialog ref={dialog} aria-label={title} className="library-dialog" onKeyDown={e => e.stopPropagation()}
      onCancel={e => { e.preventDefault(); close() }}>
      <div className="row">
        <h2>{title}</h2>
        <button className="icon" aria-label={t('Đóng hộp thoại', 'Close dialog')} onClick={close}><X /></button>
      </div>
      {children}
    </dialog>
  )
}

export function SkillLibrary({ work, openQuery, search, clear }: Props) {
  const { vi, t } = useLanguage()
  const [group, filter] = useState('All')
  const [view, setView] = useState<View>()
  const [removing, remove] = useState<Recipe | SkillSet>()
  const [error, warn] = useState('')
  const groups = skillGroups(work.recipes, false, search)
  const query = clean(search.trim())
  const sets = group === 'All' ? work.skillSets.filter(set =>
    clean([set.name, ...set.skills.map(item => pickName(item, vi))].join(' ')).includes(query)) : []
  const visible = groups.filter(g => g.items.length && (group === 'All' || group === g.name))
  const close = () => { setView(undefined); remove(undefined); warn('') }
  function saved() { close(); clear(); filter('All') }
  function createSet(item?: Tool) { setView({ type: 'set', skills: item ? [item] : [] }) }
  function confirmDelete(item: Recipe | SkillSet) {
    try {
      if ('skills' in item) work.saveSet(undefined, item)
      else work.forget(item)
      close()
    } catch (e) { warn((e as Error).message) }
  }
  return (
    <section className="workspace skill-library" aria-label={t('Kỹ năng và công cụ', 'Skills/Tools workspace')}>
      <div className="work-tools">
        <h2>{t('Kỹ năng và công cụ', 'Skills & tools')}</h2>
        <button className="primary" onClick={() => setView({ type: 'new' })}><Plus /> {t('Tạo kỹ năng', 'Create skill')}</button>
        <button className="new-set" onClick={() => createSet()}><Layers /> {t('Tạo bộ kỹ năng', 'Create skill set')}</button>
      </div>
      <div className="skill-browser work-scroll">
        <div className="skill-categories" role="group" aria-label={t('Danh mục kỹ năng', 'Skill categories')}>
          {['All', ...groups.map(g => g.name)].map(label => (
            <button key={label} aria-pressed={label === group} onClick={() => filter(label)}
              aria-label={groupLabel(label, vi)}
              data-short={label === 'Intelligence' ? 'AI' : label === 'Sources' && vi ? 'Nguồn' : groupLabel(label, vi)}>
              <span>{groupLabel(label, vi)}</span>
            </button>
          ))}
        </div>
        {enterpriseEnabled && group==='All' && <EnterpriseSkills filter={search} policies={work.bank?.policies}/>}
        {sets.length > 0 && <section aria-label={t('Bộ kỹ năng đã lưu', 'Saved skill sets')}>
          <h3>{t('Bộ kỹ năng', 'Skill sets')} <span>{sets.length}</span></h3>
          <div className="tool-options">
            {sets.map(set => <Tile key={set.name} title={set.name} icon={<ClipboardList />}
              family={set.skills.length + t(' kỹ năng', ' skills')} detail={set.skills.map(item => pickName(item, vi)).join(' → ')}
              onClick={() => setView({ type: 'set', set, skills: set.skills })} />)}
          </div>
        </section>}
        {!visible.length && !sets.length && <p role="status">{t('Không tìm thấy kỹ năng. Thử tên hoặc danh mục khác.', 'No matching skills. Try another name or category.')}</p>}
        {visible.map(({ name, items }) => (
          <section key={name} data-group={name} aria-label={groupLabel(name, vi)}>
            <h3>{name === 'VNPT' && <img width="24" height="24" src="/vnpt-ai.svg#symbol" alt="" />}{groupLabel(name, vi)} <span>{items.length}</span></h3>
            {name === 'VNPT' && <p className="vnpt-note">{vnptNote(vi)}</p>}
            <div className="tool-options">
              {items.map((item, i) => <Tile key={i} {...entryInfo(item, vi)} onClick={() => setView({ type: 'detail', item })} />)}
            </div>
          </section>
        ))}
      </div>
      {view?.type === 'new' && <LibraryDialog title={t('Tạo kỹ năng', 'Create skill')} dismiss={close}>
        <SkillForm work={work} preview submit={t('Lưu kỹ năng', 'Save skill')} saved={saved} />
      </LibraryDialog>}
      {view?.type === 'detail' && <LibraryDialog title={entryInfo(view.item, vi).title} dismiss={close}>
        <Detail item={view.item} work={work} saved={saved} openQuery={openQuery}
          addToSet={createSet} remove={remove} />
      </LibraryDialog>}
      {view?.type === 'set' && <LibraryDialog title={view.set ? t('Chỉnh sửa bộ kỹ năng', 'Edit skill set') : t('Tạo bộ kỹ năng', 'Create skill set')} dismiss={close}>
        <SetEditor work={work} initial={view.skills} set={view.set} saved={saved} openQuery={openQuery} remove={remove} />
      </LibraryDialog>}
      {removing && <LibraryDialog title={'skills' in removing ? t('Xóa bộ kỹ năng', 'Delete set') : t('Xóa kỹ năng', 'Delete skill')}
        dismiss={() => { remove(undefined); warn('') }}>
        <p>{t('Xóa “' + removing.name + '” khỏi thư viện? Các quy trình và bộ đã lưu vẫn giữ bản sao.',
          'Remove “' + removing.name + '” from the library? Workflows and other saved sets keep their copies.')}</p>
        {error && <p role="alert">{systemCopy(error, vi)}</p>}
        <div className="skill-actions">
          <button onClick={() => { remove(undefined); warn('') }}>{t('Hủy', 'Cancel')}</button>
          <button className="primary confirm-delete" onClick={() => confirmDelete(removing)}>{t('Xóa', 'Delete')}</button>
        </div>
      </LibraryDialog>}
    </section>
  )
}
