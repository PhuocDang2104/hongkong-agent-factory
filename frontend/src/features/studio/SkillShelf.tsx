import { useState } from 'react'
import {
  Blocks, Bot, Check, CodeXml, Copy, FileText, Filter, GitMerge, Layers, ListFilter, Plus,
  Rss, ScanEye, Search, Sparkles, Trash2, Workflow, X,
  AudioLines, Volume2, MessagesSquare, ScanText, FileSearch, FileCheck2, TrendingUp,
  ChartNoAxesCombined, Inbox, Reply, BellRing,
} from 'lucide-react'
import { catalog, type Skill, type Choice } from './pipeline'
import { craftRecipe, recipePrompt, runRecipe, type Recipe } from './recipes'
import { description, glyphName, pickName, sameChoice, skillGroups, skillLimit, type Tool } from './skillCatalog'
import type { Workshop } from './useWorkshop'
import { isVnpt } from './vnptSkills'
import './skills.css'
export { glyphName, pickName } from './skillCatalog'

const icons = {
  stt: AudioLines, tts: Volume2, conversationSummary: MessagesSquare, ocr: ScanText,
  informationExtraction: FileSearch, documentSummary: FileCheck2, vnSocial: TrendingUp,
  sentiment: ChartNoAxesCombined, smartbotIn: Inbox, smartbotReply: Reply, smartbotNotify: BellRing,
  rss: Rss, parse: FileText, vision: ScanEye, extract: CodeXml, unique: Copy, merge: GitMerge,
  filter: Filter, input: FileText, analyze: Bot, output: FileText, limit: ListFilter,
  operation: Layers, context: Workflow, model: Sparkles, recipe: Blocks,
}
export function Glyph({ skill }: { skill: Skill }) {
  if (skill === 'x') return <span className="network-letter x-logo">𝕏</span>
  if (skill === 'facebook') return <span className="network-letter facebook-logo">f</span>
  if (skill === 'linkedin') return <span className="network-letter linkedin-logo">in</span>
  const Icon = icons[skill]
  const icon = <Icon style={{ color: catalog[skill][2] }} />
  return isVnpt(skill)
    ? <span className="vnpt-glyph"><img src="/vnpt-ai.svg#symbol" alt="VNPT AI" />{icon}</span>
    : icon
}

export function available(work: Workshop, rulesOnly: boolean) {
  return skillGroups(work.recipes, rulesOnly).flatMap(group => group.items)
}

export function SkillForm({ work, previous, submit, saved, preview = false }: {
  work: Workshop
  previous?: Recipe
  submit: string
  saved: (item: Recipe) => void
  preview?: boolean
}) {
  const [request, describe] = useState(() => previous ? recipePrompt(previous) : '')
  const [name, rename] = useState(previous?.name ?? '')
  const [error, fail] = useState('')
  const [sample, change] = useState('#Robotics  demo\nEnergy | team@example.test\nRobotics demo')
  let output = ''
  if (preview && request.trim()) {
    try {
      output = runRecipe(craftRecipe(request, name), sample.split('\n')).join('\n') || 'No matches'
    } catch (e) { output = (e as Error).message }
  }
  return (
    <form className="skill-maker" onSubmit={e => {
      e.preventDefault()
      try { saved(work.craft(request, name, previous)) }
      catch (e) { fail((e as Error).message) }
    }}>
      {!preview && <strong><Sparkles /> Ask Factory</strong>}
      <input placeholder="Skill name (optional)" aria-label="Skill name" value={name}
        maxLength={48} onChange={e => rename(e.target.value)} />
      <textarea aria-label="Describe a skill" required rows={3} maxLength={420} value={request}
        placeholder="Keep only robotics, remove duplicates, then limit to 3"
        onChange={e => describe(e.target.value)} />
      <small>Combine filters, limits, sorting, deduplication, text cleanup or email extraction.</small>
      {preview && <details>
        <summary>Test with sample rows</summary>
        <textarea aria-label="Sample rows" rows={3} maxLength={1200} value={sample}
          onChange={e => change(e.target.value)} />
        <output>{output || 'Describe the skill to preview its output.'}</output>
      </details>}
      {previous && <small>Saved sets and existing workflows keep their copies.</small>}
      {error && <p role="alert">{error}</p>}
      <button disabled={!request.trim()} className="primary">{submit}</button>
    </form>
  )
}

export function SkillShelf({ work, rulesOnly = false, add, planning = false }: {
  work: Workshop
  rulesOnly?: boolean
  add: (choice: Choice) => void
  planning?: boolean
}) {
  const [search, find] = useState('')
  const [tip, highlight] = useState('')
  const [creating, toggle] = useState(false)
  const [error, fail] = useState('')
  const options = available(work, rulesOnly)
  const selected = work.run.session.skills ?? []
  const hint = planning ? 'Select skills for the next build. The factory connects them when you send your goal.' :
    'Click a skill to insert it, or drag its icon onto the canvas.'
  function group(title: string, items: Tool[]) {
    if (!items.length) return null
    return (
      <section key={title}>
        <h3>{title}</h3>
        {title === 'VNPT' && <p className="vnpt-note">Local previews · Sample data only. No files or messages leave this workflow.</p>}
        <div className="skill-tiles">
          {items.map(item => {
            const label = pickName(item)
            const detail = description(item)
            const picked = planning && selected.some(s => sameChoice(s, item))
            return (
              <div key={label} className="skill-choice">
                <button
                  className="flow-library-item"
                  draggable={!planning}
                  aria-label={label}
                  aria-description={detail}
                  aria-pressed={planning ? picked : undefined}
                  disabled={planning && !picked && selected.length >= skillLimit}
                  onPointerEnter={() => highlight(detail)}
                  onFocus={() => highlight(detail)}
                  onBlur={() => highlight('')}
                  onPointerLeave={() => highlight('')}
                  onDragStart={e => {
                    e.dataTransfer.setData('application/atomix', String(options.indexOf(item)))
                    e.dataTransfer.effectAllowed = 'copy'
                  }}
                  onClick={() => add(item)}
                >
                  <Glyph skill={glyphName(item)} />
                  <span>{label}</span>
                  {picked && <Check className="skill-tick" />}
                </button>
                {typeof item !== 'string' && (
                  <button className="forget-skill" aria-label={'Remove ' + label + ' from library'}
                    title="Remove from library. Existing workflows keep their copy."
                    onClick={() => {
                      try { work.forget(item); highlight('') }
                      catch { fail('The library could not be updated in this browser.') }
                    }}><Trash2 /></button>
                )}
              </div>
            )
          })}
        </div>
      </section>
    )
  }
  const groups = skillGroups(work.recipes, rulesOnly, search).map(({ name, items }) => group(name, items))
  return (
    <div className="skill-shelf">
      <div className="skill-controls">
        <label><Search /><input aria-label="Find a skill" placeholder="Search skills" type="search"
          value={search} onChange={e => find(e.target.value)} /></label>
        <button aria-label="Create skill" aria-expanded={creating} disabled={planning && selected.length >= skillLimit}
          onClick={() => { toggle(!creating); fail('') }}>
          {creating ? <X /> : <Plus />} {creating ? 'Close' : 'Create'}
        </button>
      </div>
      <div className="skill-list">
        {planning && work.skillSets.length > 0 && (
          <select className="skill-presets" aria-label="Load skill set" value="" onChange={event => {
            const set = work.skillSets.find(item => item.name === event.target.value)
            if (set) work.planSkills(set.skills)
          }}>
            <option value="" disabled>Load saved set</option>
            {work.skillSets.map(set => <option key={set.name}>{set.name}</option>)}
          </select>
        )}
        {creating && (
          <SkillForm work={work} submit="Create and add" saved={recipe => {
            fail(''); toggle(false); find(''); highlight('')
            if (!planning || !selected.some(item => sameChoice(item, recipe))) add(recipe)
          }} />
        )}
        {error && <p role="alert">{error}</p>}
        {groups.some(Boolean) ? groups : <p>No matches. Ask Factory to create a skill.</p>}
      </div>
      <div className="skill-explanation" role="status">{tip || hint}</div>
    </div>
  )
}
