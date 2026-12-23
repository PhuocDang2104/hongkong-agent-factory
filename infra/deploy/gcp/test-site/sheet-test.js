// Start the native 8104 Workspace on Sheets. A detached pane alone would
// require a live parent tab and a temporary BroadcastChannel identifier.
const language = new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'vi'
const key = 'atoms.workspace.free.v1'
try {
  const saved = JSON.parse(sessionStorage.getItem(key) || 'null')
  const work = saved?.work ?? {
    sheet: 'blank', title: 'Supplier status', blank: {}, ledger: {},
    thread: '', sent: [], drafts: {},
    db: { table: 'orders', filter: '', sql: 'SELECT * FROM orders', editor: false },
  }
  // Never replace a workbook already edited in this browser tab.
  if (!saved?.work) {
    const response = await fetch('/sheet-data.json', { credentials: 'omit' })
    if (response.ok) {
      const rows = await response.json()
      rows.forEach((values, row) => values.forEach((value, column) => {
        work.blank['ABCDEFGH'[column] + (row + 1)] = String(value)
      }))
    }
  }
  sessionStorage.setItem(key, JSON.stringify({ work, app: 'sheets' }))
} catch {
  // Browsers without session storage can still open the Sheets tab manually.
}
location.replace('/?view=workspace&mode=free&lang=' + language)
