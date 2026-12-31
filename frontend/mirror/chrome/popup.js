const by = id => document.getElementById(id)
const clock = at => new Date(at).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' })
document.documentElement.lang = 'en'
by('stop').textContent = 'End session'

async function run(op) {
  const r = await chrome.runtime.sendMessage({ op }).catch(() => null)
  const { state } = r ?? {}
  const live = state === 'running' || state === 'paused'
  by('version').textContent = r?.version ?? ''
  by('state').textContent = !r || r.failed ? 'Mirror is not responding'
    : state === 'running' ? 'Recording until ' + clock(r.until)
    : state === 'paused' ? 'Paused'
    : state === 'stopped' ? 'Session ended' : 'Not recording'
  by('detail').textContent = live || state === 'stopped'
    ? r.steps + ' steps kept in this browser'
      + (r.last ? '. Latest at ' + clock(r.last) : '')
    : 'Open ATOMS to read what is recorded and start.'
  by('pause').hidden = by('stop').hidden = !live
  by('pause').textContent = state === 'paused' ? 'Resume' : 'Pause'
  by('pause').onclick = () => run(state === 'paused' ? 'resume' : 'pause')
  by('open').dataset.view = live || state === 'stopped' ? 'mirror' : 'mirror-setup'
  by('open').textContent = state === 'stopped' ? 'See results on ATOMS' : 'Open Mirror on ATOMS'
}
by('stop').onclick = () => run('stop')
by('open').onclick = () => {
  const [home] = chrome.runtime.getManifest().externally_connectable.matches
  chrome.tabs.create({ url: home.slice(0, -1) + '?view=' + (by('open').dataset.view || 'mirror-setup') })
}
run('status')
