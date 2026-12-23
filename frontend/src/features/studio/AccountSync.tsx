import { useEffect, useState } from 'react'
import { Cloud, CloudOff } from 'lucide-react'
import { useLanguage } from './language'
import { scoped } from './employee'
import { building, loadWorkspace, type Session } from './factory'
import { recipeKey, validRecipe, type Recipe } from './recipes'
import { setKey, validSet, type SkillSet } from './skillCatalog'
import { withLegacyChat } from './useWorkshop'
import { localRegistry } from './useOperations'
import { account, equal, rowsKey, type AccountStore, type RunEntry } from './shared'
import './account-sync.css'

function useSync(store: AccountStore) {
  const [status,set] = useState(store.status)
  useEffect(() => store.subscribe(() => set(store.status)),[store])
  return status
}

export function AccountSync({store}: {store: AccountStore}) {
  const {t} = useLanguage()
  const status = useSync(store)
  if (status === 'saved' || status === 'saving') return null
  const expired = status === 'expired'
  return <div className="account-warning" role="alert">
    <CloudOff/>
    <span>{expired ? t('Phiên đã hết hạn. Đăng nhập lại để đồng bộ.', 'Session expired. Sign in again to sync.')
      : status === 'offline' ? t('Mất kết nối. Giữ trang mở để thử lưu lại.', 'Connection interrupted. Keep this page open to retry.')
      : status === 'conflict' ? t('Có thay đổi từ máy khác. Đã tải bản mới, hãy kiểm tra và sửa lại.', 'Another device edited this item. Review the latest version and reapply your changes.')
      : t('Không thể lưu thay đổi. Kiểm tra dữ liệu và dung lượng.', 'Changes could not be saved. Check the data and size.')}</span>
    <button onClick={()=>expired ? location.assign('/login') : status==='offline' ? store.refresh() : store.dismiss()}>
      {expired ? t('Đăng nhập','Sign in') : status==='offline' ? t('Thử lại','Retry') : t('Đóng','Dismiss')}
    </button>
  </div>
}

// Import is explicit. Never publish old personal chats, unsent text or tool entries.
// Existing account items win on ID collisions. Originals stay on this device.
async function importLocal(store: AccountStore) {
  const items: Record<string,unknown> = {}
  const runs: RunEntry[] = []
  const legacy = await localRegistry()
  const read = (key:string) => JSON.parse(localStorage.getItem(key) ?? 'null')
  for (const s of loadWorkspace(true).sessions.map(withLegacyChat)) {
    if (!s.versions.length && !s.messages.length && !s.skills?.length) continue
    const id = s.id
    const original = store.read<Session>('session:'+id)
    if (!original) items['session:'+id] = s
    s.versions.forEach((revision,index) => {
      const key = rowsKey(id,index+1)
      if (revision.error || building(revision) || store.read(key) ||
          (original && !equal(original.versions[index]?.spec,revision.spec))) return
      const rows = read('atomix.tool.'+id+'.'+(index+1))
      if (Array.isArray(rows) && rows.length) items[key] = rows
    })
    const graph = read(scoped('atomix.flow.v1.desk:'+id))?.graph
    if (graph && !store.read('flow:'+id)) items['flow:'+id] = graph
    if (legacy[id] && !store.read('desk:'+id)) {
      const {history,...config} = legacy[id]
      items['desk:'+id] = config
      for (const receipt of history.slice(0,15).reverse()) runs.push({desk:id,receipt})
    }
  }
  const merge = <T extends Recipe|SkillSet>(key:string, local:string, valid:(item:T)=>boolean) => {
    const existing = store.read<T[]>(key) ?? []
    const entries = read(local) as T[] | null
    const added = entries?.filter(item=>valid(item) && !existing.some(e=>e.name===item.name))
    if (added?.length) items[key] = [...added,...existing]
  }
  merge<Recipe>('recipes',recipeKey,validRecipe)
  merge<SkillSet>('sets',setKey,validSet)
  const layout = read(scoped('atomix.desks.v1'))
  if (layout && !store.read('layout')) items.layout = layout
  if (!Object.keys(items).length) return false
  if (!await store.write(items,runs)) throw Error()
  location.reload()
  return true
}

export function AccountStorage({store}: {store: AccountStore}) {
  const {t} = useLanguage()
  const status = useSync(store)
  const [busy,wait] = useState(false)
  const [notice,report] = useState('')
  const sync = async () => {
    if (!window.confirm(t(
      'Chia sẻ agent, tin nhắn Query, workflow, cấu hình, lịch sử chạy, dữ liệu công cụ và kỹ năng cũ với mọi người dùng tài khoản demo này? Chỉ nhập dữ liệu mẫu. Các mục trùng được giữ theo bản trên máy chủ.',
      'Share old agents, Query messages, workflows, settings, run history, tool entries and skills with everyone using this demo account? Import synthetic data only. Existing account items take precedence.'))) return
    wait(true)
    try {
      if (!await importLocal(store)) report(t('Không có mục mới trên máy này.', 'No new items on this device.'))
    } catch { report(t('Chưa nhập được dữ liệu.', 'Import could not be confirmed.')) }
    finally { wait(false) }
  }
  return <div className="settings-row account-storage">
    <Cloud aria-hidden/>
    <div>{status === 'saved' ? t('Đã đồng bộ tài khoản', 'Account synced')
      : status === 'saving' ? t('Đang lưu…','Saving…') : t('Kiểm tra đồng bộ','Check sync')}
      <small>{notice || t('Tin nhắn trợ lý cá nhân và dữ liệu công cụ ngoại tuyến chỉ lưu trên máy này.',
        'Personal assistant chats and offline tool data stay on this device.')}</small>
    </div>
    <button className="settings-account" disabled={busy || status!=='saved'} onClick={sync}>
      {t('Nhập từ trình duyệt','Import from browser')}
    </button>
  </div>
}

export function SharedSettings() {
  return account ? <AccountStorage store={account} /> : null
}
