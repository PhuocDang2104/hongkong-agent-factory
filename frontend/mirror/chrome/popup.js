const by = id => document.getElementById(id)
const vi = chrome.i18n.getUILanguage().startsWith('vi')
const t = (en, vn) => vi ? vn : en
const clock = at => new Date(at).toLocaleTimeString(vi ? 'vi-VN' : 'en', { hour: '2-digit', minute: '2-digit' })
document.documentElement.lang = vi ? 'vi' : 'en'
by('stop').textContent = t('End session', 'Kết thúc ca')

async function run(op) {
  const r = await chrome.runtime.sendMessage({ op }).catch(() => null)
  const { state } = r ?? {}
  const live = state === 'running' || state === 'paused'
  by('version').textContent = r?.version ?? ''
  by('state').textContent = !r || r.failed ? t('Mirror is not responding', 'Mirror chưa phản hồi')
    : state === 'running' ? t('Recording until ', 'Đang ghi đến ') + clock(r.until)
    : state === 'paused' ? t('Paused', 'Đang tạm dừng')
    : state === 'stopped' ? t('Session ended', 'Ca đã kết thúc') : t('Not recording', 'Chưa ghi')
  by('detail').textContent = live || state === 'stopped'
    ? r.steps + t(' steps kept in this browser', ' thao tác lưu trong trình duyệt này')
      + (r.last ? t('. Latest at ', '. Gần nhất lúc ') + clock(r.last) : '')
    : t('Open ATOMS to read what is recorded and start.', 'Mở ATOMS để xem Mirror ghi những gì rồi bắt đầu.')
  by('pause').hidden = by('stop').hidden = !live
  by('pause').textContent = state === 'paused' ? t('Resume', 'Tiếp tục') : t('Pause', 'Tạm dừng')
  by('pause').onclick = () => run(state === 'paused' ? 'resume' : 'pause')
  by('open').dataset.view = live || state === 'stopped' ? 'mirror' : 'mirror-setup'
  by('open').textContent = state === 'stopped' ? t('See results on ATOMS', 'Xem kết quả trên ATOMS') : t('Open Mirror on ATOMS', 'Mở Mirror trên ATOMS')
}
by('stop').onclick = () => run('stop')
by('open').onclick = () => {
  const [home] = chrome.runtime.getManifest().externally_connectable.matches
  chrome.tabs.create({ url: home.slice(0, -1) + '?view=' + (by('open').dataset.view || 'mirror-setup') + (vi ? '&lang=vi' : '') })
}
run('status')
