// Runs only inside the extension's isolated world. Maps a control to a fixed kind of screen and
// field. The short heading is returned to the observer in this tab, which only looks for a case number.
;(() => {
  const normalize = (s) =>
    (s || '')
      .slice(0, 180)
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/đ/g, 'd')
  const fieldHints = [
    ['amount', /\b(amount|price|total|so tien|tong tien|thanh tien|don gia)\b/],
    ['due', /\b(due date|deadline|han xu ly|ngay den han|han thanh toan)\b/],
    ['vendor', /\b(vendor|supplier|nha cung cap)\b/],
    [
      'code',
      /\b(reference|invoice (id|number|no)|case id|ma ho so|ma don|ma hoa don|so hoa don)\b/,
    ],
    ['owner', /\b(owner|assignee|nguoi phu trach|nguoi xu ly)\b/],
    ['status', /\b(status|state|trang thai)\b/],
    ['recipient', /^(to|recipients?|nguoi nhan|den)\b/],
    ['subject', /\b(subject|tieu de|chu de)\b/],
    ['attachment', /\b(attachment|dinh kem)\b/],
    ['date', /\b(date|ngay)\b/],
    ['note', /\b(notes?|memo|comment|ghi chu|binh luan)\b/],
    ['search', /\b(search|find|tim kiem)\b/],
    ['filter', /\b(filter|bo loc)\b/],
  ]
  const sceneHints = [
    ['invoice', /\b(invoices?|hoa don)\b/],
    ['order', /\b(purchase orders?|don mua|mua hang)\b/],
    ['ledger', /\b(reconciliation|doi chieu|cong no)\b/],
    ['ticket', /\b(tickets?|issues?|phieu viec|yeu cau ho tro)\b/],
    ['crm', /\b(customer profile|ho so khach hang|crm)\b/],
  ]
  function text(node) {
    if (
      !node ||
      node.isContentEditable ||
      node.closest('input,textarea,[role=textbox],[aria-hidden=true]') ||
      node.querySelector('input,textarea,[contenteditable]') ||
      !node.getClientRects().length
    )
      return ''
    return node.innerText?.trim().slice(0, 180) || ''
  }
  globalThis.mirrorSemantics = (el, service) => {
    const heading = text(document.querySelector('main h1,h1,[role=heading][aria-level="1"]'))
    const title = normalize(heading + ' ' + document.title)
    if (
      /\b(sign in|dang nhap|private key|mat khau|password|otp|cvv|recovery phrase|verification code)\b/.test(
        title,
      )
    )
      return null
    let label =
      el?.getAttribute?.('aria-label') ||
      text(el?.labels?.[0]) ||
      el?.getAttribute?.('placeholder') ||
      ''
    label = normalize(label)
    if (
      /\b(password|secret|api key|passcode|mat khau|otp|cvv|so the|verification code)\b/.test(label)
    )
      return null
    const grid = !!el?.closest?.('[role=gridcell],td,[role=grid]')
    const scene =
      sceneHints.find(([, r]) => r.test(title))?.[0] ||
      (service === 'issue'
        ? 'ticket'
        : service !== 'web'
          ? service
          : grid
            ? 'sheet'
            : el?.closest?.('form,[role=form]')
              ? 'form'
              : document.querySelector('table,[role=grid],[role=list]')
                ? 'list'
                : 'web')
    const field =
      fieldHints.find(([, r]) => r.test(label))?.[0] ||
      (el?.type === 'file'
        ? 'attachment'
        : el?.type === 'search'
          ? 'search'
          : grid
            ? 'cell'
            : el?.matches?.('textarea,input,[role=textbox]') || el?.isContentEditable
              ? service === 'assistant'
                ? 'prompt'
                : 'body'
              : 'none')
    return { context: scene + '.' + field, heading }
  }
})()
