import { connectAccount } from './shared'
import runtimeUrl from './tool-runtime.js?url'
import { building, loadWorkspace, packageTool, starter } from './factory'

// Only resolve existing local revisions. The URL never supplies executable content.
export async function launch(params: URLSearchParams) {
  try { await connectAccount() } catch {
    document.body.textContent = 'Could not load your workspace. Reconnect and try again.'
    return
  }
  const id = params.get('tool')
  const version = Number(params.get('version'))
  const session = id === starter.id ? starter : loadWorkspace().sessions.find((s) => s.id === id)
  const rev = session?.versions[version - 1]
  if (!session || !rev || rev.error || (session !== starter && building(rev))) {
    document.body.textContent = 'Tool unavailable. Open this version in the browser where it was built.'
    return
  }
  const html = packageTool(rev.spec, session.id, version)
  const page = new DOMParser().parseFromString(html, 'text/html')
  // Use the same fixed runtime as the download, served from this origin under the site CSP.
  page.querySelector('script:not([type])')?.remove()
  for (const sheet of Array.from(document.styleSheets)) sheet.disabled = true
  document.head.append(page.querySelector('style')!)
  document.body.replaceChildren(...Array.from(page.body.children))
  const program = document.createElement('script')
  program.type = 'module'
  program.src = runtimeUrl
  program.onerror = () => { document.body.textContent = 'Could not load the tool. Reload to try again.' }
  document.body.append(program)
}
