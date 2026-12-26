// Runs in the extension's isolated world, only in tabs opened during a session the person started.
// Reports an action, a kind of site and a kind of field. Never typed text, clipboard or page content.
// The name of a file, sheet, column or field and the link are cleaned and kept by the worker, see places.js.
;(() => {
  if (globalThis.mirrorBound) return true
  // Excel for the web keeps its cells in a frame of its own. The page around it still names the file.
  const inner = window !== top
  const restricted = () =>
    /(?:^|[./_-])(login|log-in|sign-in|signin|password|auth|oauth|checkout|payment|banking|otp)(?:[./_-]|$)/i.test(
      location.hostname + location.pathname,
    ) ||
    !!document.querySelector(
      'input[type=password],input[autocomplete^="cc-"],input[autocomplete="one-time-code"]',
    )
  if (restricted()) return false
  const classify = () => {
    const h = location.hostname,
      p = location.pathname
    if (
      [
        'mail.google.com',
        'outlook.live.com',
        'outlook.office.com',
        'outlook.office365.com',
        'outlook.cloud.microsoft',
      ].includes(h)
    )
      return p.includes('/calendar') ? 'calendar' : 'mail'
    if (h === 'docs.google.com') return p.includes('/spreadsheets/') ? 'sheet' : 'doc'
    if (h === 'chat.google.com' || h === 'web.telegram.org' || h === 'chat.zalo.me') return 'chat'
    if (inner || h === 'sheets.google.com' || h === 'excel.cloud.microsoft') return 'sheet'
    if (h === 'onedrive.live.com' || h === 'view.officeapps.live.com' || h.endsWith('.sharepoint.com')) {
      if (p.startsWith('/:x:/') || /\.xls[bmx]?\b/i.test(document.title)) return 'sheet'
      if (p.startsWith('/:w:/') || /\.docx?\b/i.test(document.title)) return 'doc'
    }
    if (h === 'drive.google.com') return 'drive'
    if (h === 'calendar.google.com') return 'calendar'
    if (
      (h === 'github.com' && /\/(issues|pull|projects)/.test(p)) ||
      h.endsWith('.atlassian.net') ||
      h === 'linear.app'
    )
      return 'issue'
    if (h === 'www.notion.so' || h === 'notion.so') return 'doc'
    if (
      [
        'chatgpt.com',
        'gemini.google.com',
        'chat.deepseek.com',
        'claude.ai',
        'chat.qwen.ai',
      ].includes(h)
    )
      return 'assistant'
    if (['www.canva.com', 'www.figma.com', 'figma.com'].includes(h)) return 'design'
    if (['teams.microsoft.com', 'teams.cloud.microsoft', 'app.slack.com'].includes(h)) return 'chat'
    if (h.endsWith('.salesforce.com') || h === 'app.hubspot.com') return 'crm'
    if (/invoice|hoa-don/i.test(p)) return 'invoice'
    return 'web'
  }
  const words = [
    ['export', /export|xuất( tệp| file| excel| csv| dữ liệu)?/i],
    ['import', /import|nhập (tệp|file|dữ liệu)/i],
    ['download', /download|tải (xuống|về)/i],
    ['upload', /upload|tải lên/i],
    ['filter', /filter|lọc|bộ lọc/i],
    ['sort', /sort|sắp xếp/i],
    ['search', /search|find|tìm( kiếm)?|tra cứu/i],
    ['open', /open|view|details?|mở|xem( chi tiết)?/i],
    ['reply', /reply( all)?|trả lời( tất cả)?/i],
    ['compose', /compose|soạn( thư)?/i],
    ['save', /save( changes)?|lưu( lại| thay đổi)?|update|cập nhật/i],
    ['send', /send|gửi( thư)?/i],
    ['create', /add( row)?|new|create|thêm( dòng)?|tạo( mới)?/i],
    ['edit', /edit|chỉnh sửa|sửa/i],
  ].map(([key, re]) => [key, new RegExp('^(' + re.source + ')(?:…|\\.{3})?$', 'iu')])
  const controller = new AbortController()
  let timer,
    beats = 0,
    marker,
    observer,
    lastAction = 0,
    last = '',
    route = location.href,
    visible = !document.hidden
  const on = (type, f) =>
    document.addEventListener(type, f, { capture: true, signal: controller.signal })
  function end() {
    controller.abort()
    clearInterval(timer)
    observer?.disconnect()
    marker?.remove()
    chrome.runtime.onMessage.removeListener(receive)
    delete globalThis.mirrorBound
  }
  function send(message) {
    try {
      chrome.runtime
        .sendMessage(message)
        .then((reply) => {
          if (!reply?.ok) end()
        })
        .catch(end)
    } catch {
      end()
    }
  }
  function stop(reason = 'stop') {
    send({ op: reason })
    end()
  }
  function emit(action, el = document.activeElement) {
    if (controller.signal.aborted || document.hidden) return
    if (restricted()) return stop('restricted')
    const service = classify()
    const result = globalThis.mirrorSemantics(el, service)
    if (!result) return stop('restricted')
    // Excel reports one copy several times, from different parts of the page.
    const signature = action + '|' + (['copy', 'paste'].includes(action) ? '' : result.context)
    if (last === signature && Date.now() - lastAction < 450) return
    last = signature
    lastAction = Date.now()
    // A case number stays in memory. The worker keeps a keyed alias of it.
    const title = document.title + ' ' + result.heading
    const codes = new Set(
      title.length <= 4097
        ? title
            .toUpperCase()
            .match(
              /(?<![\p{L}\p{N}])(?:IN|PR|REQ|PO|INV|KY|LN|TX|TKT)-[0-9]{1,18}(?![\p{L}\p{N}]|-[\p{L}\p{N}])/gu,
            ) || []
        : [],
    )
    const code = codes.size === 1 ? [...codes][0] : ''
    // Excel names a new cell up to a second after the click. Until then the box still shows the previous cell.
    const late = !!pressed && ['copy', 'paste', 'edit'].includes(action) && globalThis.mirrorArea() === pressed
    send({ op: 'signal', action, service, context: result.context, code, spot: late ? '' : result.spot, sheet: result.sheet })
    if (late) settle(presses, Date.now() + 1500)
  }
  let pressed = '',
    presses = 0
  // Names the cell of the last copy, paste or edit once the box follows the click. After another click it stays unnamed.
  function settle(press, until) {
    if (controller.signal.aborted || press !== presses) return
    const now = globalThis.mirrorArea(),
      over = Date.now() >= until
    if (now === pressed && !over) return void setTimeout(settle, 100, press, until)
    // The same box after the wait means the same cell was clicked again. A hidden page may just have stopped drawing.
    if (now === pressed && document.hidden) return
    pressed = ''
    send({ op: 'spot', spot: now })
  }
  function receive(m) {
    if (m.op === 'detach') end()
  }
  globalThis.mirrorBound = true
  chrome.runtime.onMessage.addListener(receive)
  // One button per tab. It ends the frame as well, because the worker no longer accepts its steps.
  marker = document.createElement('div')
  const root = marker.attachShadow({ mode: 'closed' }),
    button = document.createElement('button')
  button.style.cssText =
    'position:fixed;z-index:2147483647;bottom:12px;right:12px;padding:6px 10px;background:#142f58;color:white;border-radius:20px;font:12px system-ui;border:1px solid white;cursor:pointer'
  const vi = globalThis.mirrorLanguage === 'vi'
  button.textContent = vi ? '● Mirror · Bỏ qua tab này' : '● Mirror · Skip this tab'
  button.onclick = () => stop()
  root.append(button)
  if (inner) button.remove()
  document.documentElement.append(marker)
  if (!inner) emit('visit')
  on('visibilitychange', () => {
    if (!document.hidden && !visible && !inner) emit('focus')
    visible = !document.hidden
  })
  on('click', (e) => {
    if (!e.isTrusted || e.target === marker) return
    const el = e
      .composedPath()
      .find((n) => n.matches?.('button,[role=button],[role=menuitem],a[href],input[type=submit]'))
    if (!el) return
    const label = (
      el.getAttribute('aria-label') ||
      el.getAttribute('title') ||
      el.textContent ||
      ''
    )
      .trim()
      .slice(0, 65)
      .replace(/\s*\((?:Ctrl|Cmd|Command|Alt|Shift|⌘)[^)]{0,20}\)$/iu, '')
      .trim()
    emit(
      words.find(([, r]) => r.test(label))?.[0] ||
        (el.hasAttribute('download') ? 'download' : el.tagName === 'A' ? 'open' : 'click'),
      el,
    )
  })
  on('pointerdown', (e) => {
    if (!e.isTrusted || e.target.closest?.(globalThis.mirrorControls)) return
    pressed = globalThis.mirrorArea()
    presses++
  })
  for (const type of ['copy', 'paste', 'submit'])
    on(type, (e) => {
      if (e.isTrusted) emit(type, e.target)
    })
  on('change', (e) => {
    if (!e.isTrusted || !e.target.matches?.('input,select,textarea')) return
    if (
      e.target.matches(
        'input[type=password],input[autocomplete^="cc-"],input[autocomplete="one-time-code"]',
      )
    )
      return stop('restricted')
    emit(
      e.target.type === 'file'
        ? 'upload'
        : e.target.type === 'search' || e.target.matches('[role=searchbox],form[role=search] input')
          ? 'search'
          : e.target.matches('select,input[type=checkbox],input[type=radio]')
            ? 'select'
            : 'edit',
      e.target,
    )
  })
  // Classify editing without reading typed text, key events or clipboard data.
  let lastEdit = 0
  on('input', (e) => {
    if (
      !e.isTrusted ||
      !e.target.isContentEditable ||
      e.inputType === 'insertFromPaste' ||
      Date.now() - lastEdit < 5000
    )
      return
    lastEdit = Date.now()
    emit('edit', e.target)
  })
  // Count an opening, never progress text or typing inside an existing dialog.
  // A nested status or alert is a separate outcome, even inside the dialog.
  const results = '[role=status],[role=alert]'
  const dialogs = '[role=dialog],dialog'
  const visibleDialogs = new WeakSet()
  function observeDialog(el) {
    if (!el?.matches?.(dialogs)) return
    if (
      !el.isConnected ||
      el.closest('[hidden],[aria-hidden=true]') ||
      el.matches('dialog:not([open])') ||
      el.checkVisibility?.() === false
    ) {
      visibleDialogs.delete(el)
      return
    }
    if (visibleDialogs.has(el)) return
    visibleDialogs.add(el)
    emit('dialog')
  }
  observer = new MutationObserver((records) => {
    if (document.hidden) return
    let outcome
    for (const rec of records.slice(-10)) {
      if (rec.type === 'attributes') {
        observeDialog(rec.target)
        continue
      }
      for (const node of rec.removedNodes) visibleDialogs.delete(node)
      let el = (rec.target.nodeType === 3 ? rec.target.parentElement : rec.target)?.closest?.(
        results,
      )
      for (const node of rec.addedNodes) {
        observeDialog(node)
        if (!el && node.matches?.(results)) el = node
      }
      if (!el?.isConnected) continue
      const msg = el.textContent.trim().slice(0, 100)
      if (/failed|error|thất bại|lỗi|chưa lưu|không thể|not saved/i.test(msg)) outcome = 'error'
      else if (
        !outcome &&
        /^(all changes saved|changes saved|saved|đã lưu|lưu thành công)/i.test(msg)
      )
        outcome = 'saved'
    }
    if (outcome) emit(outcome)
  })
  observer.observe(document.documentElement, {
    childList: true,
    characterData: true,
    attributeFilter: ['hidden', 'aria-hidden', 'open'],
    subtree: true,
  })
  timer = setInterval(() => {
    if (restricted() || !marker.isConnected) return stop('restricted')
    if (document.hidden) return
    if (route !== location.href) {
      route = location.href
      if (!inner) emit('navigate')
    }
    // Leave the page once the session has ended or the extension was replaced.
    // An Excel page asks more often, so a frame that opened late is found within seconds.
    const excel = !inner && classify() === 'sheet' && !location.hostname.endsWith('.google.com')
    if (++beats % (excel ? 1 : 5) === 0) send({ op: 'heartbeat', excel })
  }, 3500)
  return true
})()
