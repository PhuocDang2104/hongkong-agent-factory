import { patterns, switches } from './patterns.js'
import { actions, services } from './vocabulary.js'

// The only session data a page can ask for: totals, coded steps and minutes. No rows, tabs, aliases, links or file names.
export function summarize(shift, rows, segments) {
  const count = (list, key) => Object.fromEntries([...Map.groupBy(list, key)]
    .map(([k, v]) => [k, v.length]).sort((a, b) => b[1] - a[1]))
  const minutes = {}
  for (const [app, from, to] of segments) minutes[app] = (minutes[app] ?? 0) + (to - from) / 60000
  // While the browser is in front, the site is the place. Otherwise it is the application.
  const stops = [
    ...rows.map(r => ({ at: r.at, epoch: r.epoch, place: r.service })),
    ...segments.filter(([app]) => !['browser', 'other', 'idle'].includes(app))
      .flatMap(([app, from, to, epoch]) => [{ at: from, epoch, place: app }, { at: to, epoch, place: app }]),
  ].sort((a, b) => a.at - b.at)
  return {
    schema: 'atoms.mirror/1',
    started: shift.started,
    ended: shift.ended ?? null,
    steps: rows.length,
    tabs: new Set(rows.map(r => r.tab)).size,
    sites: count(rows, r => r.service),
    apps: Object.fromEntries(Object.entries(minutes).map(([k, v]) => [k, Math.round(v * 10) / 10])
      .sort((a, b) => b[1] - a[1])),
    errors: rows.filter(r => r.action === 'error').length,
    patterns: patterns(rows),
    switches: switches(stops),
    // Only for the local timeline. Never include timestamps, tab IDs, case aliases or field values.
    recent: rows.slice(-40).filter(r => services.includes(r.service) && actions.includes(r.action))
      .map(r => r.service + '.' + r.action),
  }
}
