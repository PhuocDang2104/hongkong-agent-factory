import markup from './index.html?raw'

// This route owns the document. Studio, tools and /login load in separate documents.
// Only the checked-in template supplies markup and script URLs.
export async function mountLanding(signedIn: boolean) {
  const page = new DOMParser().parseFromString(markup, 'text/html')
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
    if (signedIn) page.querySelector('a.login')?.remove()
    document.body.replaceWith(page.body)
    await Promise.all(scripts.map(src => new Promise<void>((resolve, reject) => {
      const script = document.createElement('script')
      script.async = false
      script.src = src
      script.onload = () => resolve()
      script.onerror = () => reject(new Error('Cannot load ' + src))
      document.head.append(script)
    })))
  } catch {
    // Keep the workspace accessible if a static file failed to download.
    document.body.className = ''
    const factory = document.createElement('a')
    factory.href = '/?view=building'
    factory.textContent = 'Open Factory'
    document.body.replaceChildren('The ATOMS tour could not load. ', factory)
  }
}
