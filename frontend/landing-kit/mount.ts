import { recorderWorkspaceEnabled } from '../src/features/studio/deployment'
import { employeeSession } from '../src/features/studio/employee'
import { factoryEntry } from '../src/features/studio/mirror/visit'

// The public tour and sign-in each own a document. Studio and tools stay independent.
// Only the checked-in template supplies markup and script URLs.
export async function mountLanding(markup: string, setupLogin?: () => void) {
  const login = !!setupLogin
  const page = new DOMParser().parseFromString(markup, 'text/html')
  if (!login && recorderWorkspaceEnabled) page.body.dataset.paEntry = 'true'
  if (!login && employeeSession()) {
    page.body.dataset.entry = factoryEntry(false)
    page.body.dataset.entryVi = factoryEntry(true)
  }
  document.title = page.title
  document.documentElement.lang = page.documentElement.lang
  document.head.querySelectorAll('meta[name="theme-color"],meta[name="description"],link[rel="icon"]')
    .forEach(node => node.remove())
  document.head.append(...page.head.querySelectorAll('meta[name="theme-color"],meta[name="description"]'))

  const styles: Promise<void>[] = []
  for (const link of page.head.querySelectorAll('link')) {
    if (link.rel === 'stylesheet') {
      styles.push(new Promise<void>((resolve, reject) => {
        link.onload = () => resolve()
        link.onerror = () => reject(new Error('Cannot load ' + link.href))
      }))
    }
    document.head.append(link)
  }
  // Fetch the classic scripts in parallel while styles settle. Their execution
  // order matters because the timeline measures the styled scene at startup.
  const scripts = Array.from(page.scripts, script => script.getAttribute('src')!)
  for (const src of scripts) {
    const hint = document.createElement('link')
    hint.rel = 'preload'
    hint.as = 'script'
    hint.href = src
    document.head.append(hint)
  }
  try {
    await Promise.all(styles)
    document.body.replaceWith(page.body)
    setupLogin?.()
    await Promise.all(scripts.map(src => new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.async = false
      script.src = src
      script.onload = () => resolve()
      // The only script on the login page is decorative. Keep the form usable without it.
      script.onerror = () => login ? resolve() : reject(new Error('Cannot load ' + src))
      document.head.append(script)
    })))
  } catch {
    // Preserve the selected language when retrying sign-in.
    document.body.className = ''
    const factory = document.createElement('a')
    const vi = new URLSearchParams(location.search).get('lang') === 'vi'
    if (login) {
      factory.href = location.href
      factory.textContent = vi ? 'Thử lại' : 'Retry'
    } else if (recorderWorkspaceEnabled) {
      factory.href = '/?view=pa&lang=' + (vi ? 'vi' : 'en')
      factory.textContent = vi ? 'Trải nghiệm ngay' : 'Try now'
    } else {
      factory.href = vi ? '/login?lang=vi' : '/login'
      factory.textContent = vi ? 'Mở Factory' : 'Open Factory'
    }
    document.body.replaceChildren(vi ? 'Không thể tải trang ATOMS. ' : 'This ATOMS page could not load. ', factory)
  }
}
