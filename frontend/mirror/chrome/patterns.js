// Finds work that repeats in one session. Input is a list of coded steps, output is coded too.
// A match is a hypothesis for the person to confirm. It never proves two values were the same.
import { validContext } from './vocabulary.js'

const follows = {
  copy: ['paste'],
  export: ['import', 'upload'],
  download: ['import', 'upload'],
  filter: ['export', 'download'],
  search: ['open', 'download'],
  open: ['reply', 'compose'],
}
const crossTab = ['copy', 'export', 'download']
const finish = ['save', 'submit', 'saved', 'send']
const passive = ['click', 'dialog', 'focus', 'visit', 'navigate', 'saved']
const step = (row) => row.service + '.' + row.action

// Only consider the rows actually used to form this pattern. The page never receives their contexts.
function fieldTypes(rows) {
  const fields = new Set()
  for (const { context } of rows) {
    if (!validContext(context)) continue
    const [, field] = context.split('.')
    if (field !== 'none') fields.add(field)
  }
  return fields.size ? { fields: [...fields] } : {}
}

// Pairs such as copy then paste. Each start is used once, and a later copy replaces an earlier one.
function transfers(rows) {
  const runs = []
  let pending = [], recent = [], previous
  for (const e of rows) {
    if (previous && (e.epoch !== previous.epoch || e.at - previous.at > 120000)) pending = recent = []
    previous = e
    pending = pending.filter(x => e.at - x.at <= 120000)
    recent = recent.filter(x => e.at - x.b.at <= 45000)
    const same = x => x.b.tab === e.tab && (!x.b.tag || !e.tag || x.b.tag === e.tag)
    if (e.action === 'error') {
      const run = recent.findLast(same)
      if (run && (!run.finished || e.at - run.finished < 15000)) run.failed = true
      pending = pending.filter(x => x.tab !== e.tab)
      continue
    }
    if (finish.includes(e.action)) {
      const run = recent.findLast(x => same(x) && !x.c)
      if (run) Object.assign(run, { c: e, finished: e.at })
    }
    const matches = pending.filter(x => follows[x.action].includes(e.action)
      && (!x.tag || !e.tag || x.tag === e.tag)
      && (crossTab.includes(x.action) ? x.tab !== e.tab : x.tab === e.tab))
    const start = matches.findLast(x => x.tag && x.tag === e.tag) ?? (matches.length === 1 ? matches[0] : null)
    if (start) {
      const run = { a: start, b: e }
      runs.push(run)
      recent = [...recent, run]
      pending = pending.filter(x => x !== start)
    }
    if (follows[e.action]) {
      pending = pending.filter(x => e.action === 'copy' ? x.action !== 'copy'
        : x.tab !== e.tab || x.action !== e.action || (x.tag && e.tag && x.tag !== e.tag))
      pending.push(e)
    }
    if (e.action === 'paste') pending = pending.filter(x => x.action !== 'copy')
  }
  const groups = Map.groupBy(runs.filter(r => !r.failed), r => step(r.a) + ' ' + step(r.b))
  return [...groups.values()].map(group => {
    const [{ a, b, c }] = group
    const end = c && group.every(r => r.c && step(r.c) === step(c)) ? [step(c)] : []
    return {
      steps: [step(a), step(b), ...end],
      count: group.length,
      cases: new Set(group.filter(r => r.a.tag && r.b.tag).map(r => r.a.tag)).size,
      ...fieldTypes(group.flatMap(r => end.length ? [r.a, r.b, r.c] : [r.a, r.b])),
      runs: group.map(r => [r.a, r.b]),
    }
  })
}

// Longer routines that start with finding something, change it and finish with a save or send.
function routines(rows) {
  const open = new Map(), done = []
  let previous
  const close = key => {
    const trail = open.get(key)
    open.delete(key)
    if (trail && finish.includes(trail.at(-1).action)) done.push(trail)
  }
  for (const e of rows) {
    if (previous && e.epoch !== previous.epoch) open.clear()
    const key = e.tag || ''
    if (previous && e.at - previous.at > 120000) open.delete('')
    previous = e
    if (e.action === 'error') {
      open.delete(key)
      const last = done.findLast(t => t.at(-1).tab === e.tab)
      if (last && e.at - last.at(-1).at < 15000) last.failed = true
      continue
    }
    if (passive.includes(e.action)) continue
    const trail = open.get(key) ?? []
    const last = trail.at(-1)
    if (last && last.tab === e.tab && last.action === e.action && e.at - last.at < 1500) continue
    trail.push(e)
    open.set(key, trail)
    if (finish.includes(e.action) || trail.length > 12) close(key)
  }
  const groups = Map.groupBy(done.filter(t => !t.failed && t.length >= 3), t => t.map(step).join(' '))
  return [...groups.values()].flatMap(group => {
    const steps = group[0].map(step), kinds = group[0].map(e => e.action)
    const find = kinds.findIndex(k => ['search', 'filter', 'open', 'create', 'select'].includes(k))
    const edit = kinds.findIndex(k => ['paste', 'edit', 'upload', 'compose', 'reply'].includes(k))
    if (find < 0 || edit <= find) return []
    return [{ steps, count: group.length, cases: new Set(group.map(t => t[0].tag).filter(Boolean)).size,
      ...fieldTypes(group.flat()), runs: group }]
  })
}

function repeated(rows) {
  const within = (short, long) => short.every(s => long.includes(s))
  const pairs = transfers(rows).filter(p => p.count >= 2)
  const longer = routines(rows).filter(p => p.count >= 2 && !pairs.some(q => within(q.steps, p.steps)))
  return [...pairs, ...longer].sort((a, b) => b.count - a.count || b.steps.length - a.steps.length)
}
export function patterns(rows) {
  return repeated(rows).slice(0, 6).map(({ runs, ...pattern }) => pattern)
}

// The links behind one repeated sequence, most used first. Matches route() in mirror.py: a transfer goes from
// where something was taken to where it was put, anything else from the first step to the last.
export function endpoints(rows, steps) {
  const all = repeated(rows), same = n => p => p.steps.slice(0, n).join() === steps.slice(0, n).join()
  // A save can join or leave the end of a sequence while the session goes on.
  const { runs = [] } = all.find(p => p.steps.length === steps.length && same()(p)) ?? all.find(same(2)) ?? {}
  const used = pick => {
    const counts = new Map()
    for (const run of runs) {
      const { place } = pick(run)
      if (!place) continue
      const seen = counts.get(place.link)
      counts.set(place.link, { place: place.name || !seen ? place : seen.place, count: (seen?.count ?? 0) + 1 })
    }
    return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, 3).map(({ place }) => place)
  }
  return {
    source: used(run => run.find(r => ['copy', 'export', 'download'].includes(r.action)) ?? run[0]),
    target: used(run => run.find(r => ['paste', 'import', 'upload'].includes(r.action)) ?? run.at(-1)),
  }
}

// How often the person moves between two places, such as Zalo and Excel. Direction is ignored.
export function switches(stops) {
  const counts = new Map()
  let previous
  for (const stop of stops) {
    if (stop.place === previous?.place) { previous = stop; continue }
    if (previous && stop.epoch === previous.epoch && stop.at - previous.at <= 120000) {
      const key = [previous.place, stop.place].sort().join(' ')
      counts.set(key, (counts.get(key) ?? 0) + 1)
    }
    previous = stop
  }
  return [...counts].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 5)
    .map(([key, count]) => ({ between: key.split(' '), count }))
}
