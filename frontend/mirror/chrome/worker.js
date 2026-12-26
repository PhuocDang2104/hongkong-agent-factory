import { caseAlias } from './case.js'
import { context as sequence } from './patterns.js'
import { locate, spotName } from './places.js'
import { summarize } from './summary.js'
import { actions, apps, services, validContext } from './vocabulary.js'

const { version, externally_connectable: { matches } } = chrome.runtime.getManifest()
const sites = matches.map(m => m.slice(0, -2))
const guide = '/?view=mirror-setup'
const desktop = 'vn.atoms.mirror'
const block = 100
const limit = 20000
// Only these steps use one column or field. For a menu or a save it would name whatever was selected before.
const touches = ['copy', 'paste', 'edit', 'select']
const store = chrome.storage.local

// The session, its rows, places and app times live only in this browser profile.
let shift, rows, segments, places, ready
const load = () => ready ??= (async () => {
  shift = (await store.get('shift')).shift ?? null
  segments = (await store.get('segments')).segments ?? []
  places = (await store.get('places')).places ?? []
  const last = shift ? Math.floor(shift.steps / block) : 0
  rows = (await store.get('rows-' + last))['rows-' + last] ?? []
})()
const saveShift = () => store.set({ shift })
async function wipe() {
  await store.clear()
  await chrome.storage.session.clear()
  shift = null
  rows = []
  segments = []
  places = []
}
async function allRows() {
  const keys = Array.from({ length: Math.floor((shift?.steps ?? 0) / block) + 1 }, (_, i) => 'rows-' + i)
  const saved = await store.get(keys)
  return keys.flatMap(k => saved[k] ?? [])
    .map(([at, epoch, tab, service, action, tag, context, place, spot]) =>
      ({ at, epoch, tab, service, action, tag, context, place: places[place], spot }))
}
// Rows refer to a place by its position, so each link, file name and sheet name is stored once.
async function placeOf(service, tab, sheet) {
  const found = locate(service, tab.url, tab.title, sheet)
  if (!found) return -1
  // The page around an Excel frame knows the file but not the sheet. It means the sheet used last.
  const known = places.findLastIndex(p => p.link === found.link && p.name === found.name && (p.sheet === found.sheet || !found.sheet))
  if (known >= 0 || places.length >= 300) return known
  places.push(found)
  await store.set({ places })
  return places.length - 1
}

const site = tab => {
  if (!tab?.url || tab.incognito || !/^https?:/.test(tab.url)) return ''
  const { origin } = new URL(tab.url)
  return sites.includes(origin) ? '' : origin
}
// Excel for the web draws its cells in a frame from this host. Other frames are only asked for their address.
const office = address => /^https:\/\/([\w-]+\.)*[\w-]*excel\.officeapps\.live\.com\//.test(address ?? '')
async function attach(id) {
  if (shift?.state !== 'running') return
  const tab = await chrome.tabs.get(id).catch(() => null)
  const { skipped = [] } = await chrome.storage.session.get('skipped')
  if (!site(tab) || skipped.includes(id)) return
  try {
    const found = await chrome.scripting.executeScript({ target: { tabId: id, allFrames: true }, func: () => location.href })
    const target = { tabId: id, frameIds: [0, ...found.filter(f => f.frameId && office(f.result)).map(f => f.frameId)] }
    await chrome.scripting.executeScript({ target, func: l => { globalThis.mirrorLanguage = l }, args: [shift.language] })
    await chrome.scripting.executeScript({ target, files: ['semantics.js', 'observer.js'] })
  } catch { /* Chrome protects some pages, such as its web store. */ }
}
async function attachVisible() {
  for (const tab of await chrome.tabs.query({ active: true })) await attach(tab.id)
}
async function detachAll() {
  const tabs = await chrome.tabs.query({ url: ['http://*/*', 'https://*/*'] })
  await Promise.allSettled(tabs.map(tab => chrome.tabs.sendMessage(tab.id, { op: 'detach' })))
}
async function badge() {
  const state = shift?.state
  await chrome.action.setBadgeBackgroundColor({ color: '#2354df' })
  await chrome.action.setBadgeText({ text: state === 'running' ? 'ON' : state === 'paused' ? 'II' : '' })
}

// The optional desktop module names the application in front. Chrome starts it for this extension
// only, and it ends with the connection. No port is opened on the computer.
let port, module = 'unknown'
function connect(keep) {
  if (port) return Promise.resolve()
  return new Promise(resolve => {
    const link = chrome.runtime.connectNative(desktop)
    port = link
    const end = state => {
      clearTimeout(timer)
      if (port === link) {
        port = null
        module = state
      }
      resolve()
    }
    // Windows needs a few seconds for a first start. A silent module must not block the session.
    const timer = setTimeout(() => { end('failed'); link.disconnect() }, 12000)
    link.onMessage.addListener(message => {
      if (typeof message?.version === 'string') {
        clearTimeout(timer)
        module = 'ready'
        // A session may have started while this check was waiting. It keeps the connection.
        if (!keep && shift?.state !== 'running') { port = null; link.disconnect() }
        resolve()
      } else if (typeof message?.app === 'string') queue(() => sample(message.app))
    })
    link.onDisconnect.addListener(() =>
      end(/not found|forbidden/i.test(chrome.runtime.lastError?.message ?? '') ? 'missing' : 'failed'))
  })
}
function disconnect() {
  const link = port
  port = null
  link?.disconnect()
}
let saved = 0
async function sample(name) {
  if (shift?.state !== 'running' || Date.now() >= shift.until) return
  const away = await chrome.idle.queryState(120) !== 'active'
  const app = away ? 'idle' : apps.includes(name) ? name : 'other'
  const now = Date.now(), last = segments.at(-1)
  const same = last && last[0] === app && last[3] === shift.epoch && now - last[2] < 10000
  if (same) last[2] = now
  else {
    // The previous application was in front until this one replaced it.
    if (last && last[3] === shift.epoch && now - last[2] < 10000) last[2] = now
    segments.push([app, now, now, shift.epoch])
  }
  if (segments.length >= limit) return stop('full')
  if (!same || now - saved > 10000) {
    saved = now
    await store.set({ segments })
  }
}

async function start({ hours, language }) {
  if (shift && shift.state !== 'stopped') return
  await wipe()
  const now = Date.now()
  shift = {
    state: 'running', started: now, until: now + Math.min(Math.max(Number(hours) || 8, 0.25), 12) * 3600000,
    epoch: 0, steps: 0, last: null, language: language === 'vi' ? 'vi' : 'en',
    seed: Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, '0')).join(''),
  }
  await saveShift()
  await chrome.alarms.create('end', { when: shift.until })
  await chrome.alarms.create('check', { periodInMinutes: 1 })
  await badge()
  await attachVisible()
  connect(true)
}
async function stop(reason) {
  if (!shift || shift.state === 'stopped') return
  Object.assign(shift, { state: 'stopped', ended: Math.min(Date.now(), shift.until), reason })
  // Aliases of case numbers cannot be linked to a later session once the seed is gone.
  delete shift.seed
  await store.set({ shift, segments })
  await chrome.alarms.clearAll()
  disconnect()
  await detachAll()
  await badge()
}
async function pause(paused) {
  if (shift?.state !== (paused ? 'running' : 'paused')) return
  shift.state = paused ? 'paused' : 'running'
  shift.epoch++
  await saveShift()
  await badge()
  if (paused) {
    disconnect()
    await detachAll()
  } else {
    await attachVisible()
    connect(true)
  }
}
async function expire() {
  if (shift && shift.state !== 'stopped' && Date.now() >= shift.until) await stop('time')
}
async function record(message, tab) {
  await expire()
  if (shift?.state !== 'running') return { ok: false }
  const session = await chrome.storage.session.get(['skipped', 'tabs'])
  if (message.op === 'stop') {
    await chrome.storage.session.set({ skipped: [...session.skipped ?? [], tab.id] })
    return { ok: false }
  }
  // A page that turns into a sign-in or payment page is left alone until the next page load.
  if (message.op === 'restricted' || !site(tab) || session.skipped?.includes(tab.id)) return { ok: false }
  if (message.op === 'heartbeat') {
    if (message.excel) await attach(tab.id)
    return { ok: true }
  }
  if (message.op === 'spot') {
    // The cell of a copy, paste or edit that was counted before the page named it.
    const row = rows.findLast(r => r[2] === session.tabs?.[tab.id])
    if (!row || row[8] || !touches.includes(row[4]) || Date.now() - row[0] > 5000) return { ok: true }
    row[8] = spotName(row[3], message.spot)
    await store.set({ ['rows-' + Math.floor((shift.steps - 1) / block)]: rows })
    return { ok: true }
  }
  const { service, action, context, code, spot, sheet } = message
  if (message.op !== 'signal' || !services.includes(service) || !actions.includes(action)
    || !validContext(context)) return { ok: false }
  const known = session.tabs ?? {}
  if (!known[tab.id]) {
    known[tab.id] = Object.keys(known).length + 1
    await chrome.storage.session.set({ tabs: known })
  }
  if (shift.steps % block === 0) rows = []
  rows.push([Date.now(), shift.epoch, known[tab.id], service, action, code ? await caseAlias(shift.seed, code) : '', context,
    await placeOf(service, tab, sheet), touches.includes(action) ? spotName(service, spot) : ''])
  const key = 'rows-' + Math.floor(shift.steps / block)
  shift.steps++
  shift.last = Date.now()
  await store.set({ [key]: rows, shift })
  if (shift.steps >= limit) await stop('full')
  return { ok: shift.state === 'running' }
}

function status() {
  const { state = 'idle', started, until, ended, steps = 0, last, reason } = shift ?? {}
  return { version, state, started, until, ended, steps, last, reason, module, connected: !!port }
}
async function command(message) {
  await expire()
  switch (message?.op) {
    case 'start': await start(message); break
    case 'pause': await pause(true); break
    case 'resume': await pause(false); break
    case 'stop': await stop('person'); break
    case 'clear': await stop('person'); await wipe(); await badge(); break
    case 'report': return { ...status(), report: shift && summarize(shift, await allRows(), segments) }
    // Links and names are never part of a report. The page asks for one sequence of one session at a time.
    case 'context': return { ...status(), context: shift && shift.started === message.started && Array.isArray(message.steps)
      ? sequence(await allRows(), message.steps) : null }
  }
  return status()
}

// One queue keeps the order of steps and avoids two writers on the same block.
let tail = Promise.resolve()
function queue(task) {
  const result = tail.then(load).then(task)
  tail = result.catch(() => null)
  return result
}
// Looking for the desktop module can take seconds, so it never holds up the queue.
async function look() {
  await queue(expire)
  await connect(shift?.state === 'running')
  return status()
}
const run = message => message?.op === 'module' ? look() : queue(() => command(message))
const answer = (work, reply) => {
  work.then(reply, () => reply({ version, failed: true }))
  return true
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return
  if (sender.url === chrome.runtime.getURL('popup.html')) return answer(run(message), reply)
  if (sender.tab && (sender.frameId === 0 || office(sender.url))) return answer(queue(() => record(message, sender.tab)), reply)
})
// Chrome only delivers messages from the ATOMS sites in the manifest. Check the origin again here.
chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  if (!sites.includes(sender.origin) || sender.frameId !== 0) return
  return answer(run(message), reply)
})
chrome.tabs.onActivated.addListener(({ tabId }) => queue(() => attach(tabId)))
chrome.tabs.onUpdated.addListener((id, change, tab) => {
  if (change.status === 'complete' && tab.active) queue(() => attach(id))
})
chrome.windows.onFocusChanged.addListener(id => {
  if (id !== chrome.windows.WINDOW_ID_NONE) queue(attachVisible)
})
chrome.alarms.onAlarm.addListener(({ name }) => queue(async () => {
  await expire()
  // The desktop module may have been closed, or installed after the session began.
  if (name === 'check' && shift?.state === 'running') connect(true)
}))
// Permission covers one sitting. Restarting Chrome or replacing the extension ends the session.
chrome.runtime.onStartup.addListener(() => queue(() => stop('restart')))
chrome.runtime.onInstalled.addListener(async ({ reason }) => {
  if (reason === 'update') await queue(() => stop('update'))
  if (reason !== 'install' && reason !== 'update') return
  // Bring the person straight back to the guide that is waiting for this extension.
  const open = await chrome.tabs.query({ url: sites.map(s => s + '/*') })
  const tab = open.find(t => t.url.includes(guide.slice(1))) ?? null
  if (tab) {
    await chrome.tabs.update(tab.id, { active: true })
    await chrome.windows.update(tab.windowId, { focused: true })
  } else if (reason === 'install') await chrome.tabs.create({ url: sites[0] + guide })
})
