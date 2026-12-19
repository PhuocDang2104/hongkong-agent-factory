import { useState } from 'react'
import {
  Blocks, Bot, Check, CodeXml, Copy, FileText, Filter, GitMerge, Layers, ListFilter, Plus,
  Rss, ScanEye, Search, Sparkles, Trash2, Workflow, X,
} from 'lucide-react'
import { catalog, modelSkill, type Skill, type Choice } from './pipeline'
import { describeRecipe, type Recipe } from './recipes'
import type { Workshop } from './useWorkshop'
import './skills.css'

const icons = {
  rss: Rss, parse: FileText, vision: ScanEye, extract: CodeXml, unique: Copy, merge: GitMerge,
  filter: Filter, input: FileText, analyze: Bot, output: FileText, limit: ListFilter,
  operation: Layers, context: Workflow, model: Sparkles, recipe: Blocks,
}
export function Glyph({ skill }: { skill: Skill }) {
  if (skill === 'x') return <span className="network-letter x-logo">𝕏</span>
  if (skill === 'facebook') return <span className="network-letter facebook-logo">f</span>
  if (skill === 'linkedin') return <span className="network-letter linkedin-logo">in</span>
  const Icon = icons[skill]
  return <Icon style={{ color: catalog[skill][2] }} />
}

const tips = {
  x: 'Read sample X posts, one per line. Edit the sample text in the inspector.',
  facebook: 'Read sample Facebook posts with image annotations.',
  linkedin: 'Read sample company updates and product announcements.',
  rss: 'Start with sample feed items, each containing a topic and a title.',
  input: 'Provide your own sample rows, one per line.',
  vision: 'Read the demo labels attached to image posts. No images are uploaded.',
  extract: 'Strip hashtag symbols and collapse repeated spaces.',
  parse: 'Normalize the spacing around topic and title separators.',
  filter: 'Keep rows matching any of your comma-separated keywords.',
  unique: 'Collapse repeated rows, ignoring case and accents.',
  merge: 'Combine the connected branches into a single list of rows.',
  limit: 'Keep the first 1 to 100 results. Set the count in the inspector.',
  analyze: 'Match incoming stories against known items and keep the new ones.',
  model: 'Use simulated model output to format a brief or count stories by topic.',
}
const sections = [
  ['Sources', ['x', 'facebook', 'linkedin', 'rss', 'input']],
  ['Processing', ['extract', 'parse', 'merge', 'filter', 'unique', 'limit']],
  ['Intelligence', ['vision', 'analyze', 'model']],
] as const
export const pickName = (choice: Choice) => typeof choice === 'string' ? catalog[choice][0] : choice.name
export const glyphName = (choice: Choice) => typeof choice === 'string' ? choice : 'recipe'

export function available(work: Workshop, rulesOnly: boolean) {
  return [...work.recipes, ...sections.flatMap(([, skills]) => [...skills]).filter(k => !rulesOnly || !modelSkill(k))]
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
  const [request, describe] = useState('')
  const [name, rename] = useState('')
  const [error, fail] = useState('')
  const options = available(work, rulesOnly)
  const selected = work.run.session.skills ?? []
  const hint = planning ? 'Select skills for the next build. The factory connects them when you send your goal.' :
    'Click a skill to insert it, or drag its icon onto the canvas.'
  function group(title: string, entries: readonly (keyof typeof tips | Recipe)[]) {
    const shown = entries.filter(entry => options.includes(entry) &&
      (pickName(entry) + ' ' + (typeof entry === 'string' ? tips[entry] : describeRecipe(entry)))
        .toLowerCase().includes(search.trim().toLowerCase()))
    if (!shown.length) return null
    return (
      <section key={title}>
        <h3>{title}</h3>
        <div className="skill-tiles">
          {shown.map(item => {
            const label = pickName(item)
            const description = typeof item === 'string' ? tips[item] : describeRecipe(item)
            const picked = planning && selected.some(s => JSON.stringify(s) === JSON.stringify(item))
            return (
              <div key={label} className="skill-choice">
                <button
                  className="flow-library-item"
                  draggable={!planning}
                  aria-label={label}
                  aria-description={description}
                  aria-pressed={planning ? picked : undefined}
                  onPointerEnter={() => highlight(description)}
                  onFocus={() => highlight(description)}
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
  const groups = [group('My skills', work.recipes), ...sections.map(([label, items]) => group(label, items))]
  return (
    <div className="skill-shelf">
      <div className="skill-controls">
        <label><Search /><input aria-label="Find a skill" placeholder="Search skills" type="search"
          value={search} onChange={e => find(e.target.value)} /></label>
        <button aria-label="Create skill" aria-expanded={creating} onClick={() => { toggle(!creating); fail('') }}>
          {creating ? <X /> : <Plus />} {creating ? 'Close' : 'Create'}
        </button>
      </div>
      <div className="skill-list">
        {creating && (
          <form className="skill-maker" onSubmit={e => {
            e.preventDefault()
            try {
              const recipe = work.craft(request, name)
              describe(''); rename(''); fail(''); toggle(false); find(''); highlight('')
              add(recipe)
            } catch (error) { fail((error as Error).message) }
          }}>
            <strong><Sparkles /> Ask Factory</strong>
            <input placeholder="Skill name (optional)" aria-label="Skill name" value={name}
              maxLength={48} onChange={e => rename(e.target.value)} />
            <textarea aria-label="Describe a skill" required rows={3} maxLength={420} value={request}
              placeholder="Keep only robotics, remove duplicates, then limit to 3"
              onChange={e => describe(e.target.value)} />
            <small>Combine filters, limits, sorting, deduplication, text cleanup or email extraction.</small>
            <button disabled={!request.trim()} className="primary">Create and add</button>
          </form>
        )}
        {error && <p role="alert">{error}</p>}
        {groups.some(Boolean) ? groups : <p>No matches. Ask Factory to create a skill.</p>}
      </div>
      <div className="skill-explanation" role="status">{tip || hint}</div>
    </div>
  )
}
