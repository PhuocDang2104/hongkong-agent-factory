import { account, connectAccount, rowsKey } from './shared'
import { employeeSession, roles } from './employee'
import { privateWorkspace } from './deployment'
import { registerOf } from './manualRegister'
import runtimeUrl from './tool-runtime.js?url'
import { building, loadWorkspace, packageTool, starter } from './factory'

// A noopener tab has no sessionStorage. Profile selects which HttpOnly cookie
// to validate and never grants access by itself.
export async function launch(params: URLSearchParams) {
  const profile = !privateWorkspace && params.has('profile') ? roles.find(r => r === params.get('profile')) : employeeSession()
  try { await connectAccount(profile) } catch {
    document.body.textContent = 'Could not load your workspace. Reconnect and try again.'
    return
  }
  const id = params.get('tool')
  const version = Number(params.get('version'))
  const session = id === starter.id ? starter : loadWorkspace().sessions.find((s) => s.id === id)
  const rev = session?.versions[version - 1]
  if (!session || !rev || rev.error || (session !== starter && building(rev))) {
    document.body.textContent = 'Tool unavailable. Open this version from its workspace.'
    return
  }
  const html = packageTool(rev.spec, session.id, version)
  const page = new DOMParser().parseFromString(html, 'text/html')
  // Use the same fixed runtime as the download, served from this origin under the site CSP.
  page.querySelector('script:not([type])')?.remove()
  for (const sheet of Array.from(document.styleSheets)) sheet.disabled = true
  document.head.append(page.querySelector('style')!)
  document.body.replaceChildren(...Array.from(page.body.children))
  if (registerOf(rev.factory?.graph)) document.getElementById('editor')!.dataset.register='typed'
  const store = account
  if (store) {
    const key = rowsKey(session.id,version)
    const read = () => structuredClone(store.read<string[][]>(key) ?? [])
    const memory = document.getElementById('memory')!
    memory.setAttribute('role','status')
    const status = () => {
      memory.textContent = {
        saved:'Shared demo · Sample data only', saving:'Saving…',
        conflict:'Another tab saved changes. Check the rows before retrying.',
        offline:'Offline · Keep this tab open to retry', expired:'Session expired · Sign in again',
        rejected:'Unable to save. Check data or size.',
      }[store.status]
    }
    status()
    // The offline HTML contains no account data and receives no persistence adapter.
    Object.assign(document.getElementById('editor')!,{studioRecords:{
      read,
      save:(rows:string[][])=>store.write({[key]:structuredClone(rows)}),
      subscribe:(update:(rows:string[][])=>void)=>store.subscribe(keys=>{
        status()
        if (keys.has(key)) update(read())
      }),
    }})
  }
  const program = document.createElement('script')
  program.type = 'module'
  program.src = runtimeUrl
  program.onerror = () => { document.body.textContent = 'Could not load the tool. Reload to try again.' }
  document.body.append(program)
}
