// Only the packaged Studio may prepare a task. Only the extension popup can start it.
(() => {
  const here = new URL(location.href)
  if ((here.protocol==='https:' ? here.port!=='' : !['8104','8080'].includes(here.port)) || here.pathname !== '/' ||
      here.searchParams.has('sheet') ||
      here.searchParams.has('demo') || here.searchParams.has('recipe') || globalThis.atomsBridge) return
  globalThis.atomsBridge = true
  addEventListener('message', async event => {
    const msg = event.data
    if (event.source !== window || event.origin !== location.origin ||
        msg?.channel !== 'atoms.web.1' || typeof msg.id !== 'string' || msg.id.length > 64) return
    const view = new URL(location.href).searchParams.get('view')
    if (view !== 'recorder' && (!['assistant','pa'].includes(view) || msg.request?.op !== 'capabilities')) return
    try {
      const reply = await chrome.runtime.sendMessage({from:'studio', request:msg.request})
      window.postMessage({channel:'atoms.extension.1', id:msg.id, reply}, location.origin)
    } catch { /* A missing or reloaded extension fails the next heartbeat. */ }
  })
})()
