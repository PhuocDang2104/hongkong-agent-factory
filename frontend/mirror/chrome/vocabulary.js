// The only words an observer may report. Pages show their own labels for these codes.
export const services = ['mail', 'sheet', 'drive', 'doc', 'issue', 'crm', 'invoice', 'calendar',
  'chat', 'assistant', 'design', 'web']
export const actions = ['visit', 'focus', 'navigate', 'search', 'filter', 'open', 'edit', 'create',
  'select', 'sort', 'copy', 'paste', 'export', 'download', 'upload', 'import', 'compose', 'reply',
  'send', 'save', 'submit', 'saved', 'error', 'dialog', 'click']
// Applications the desktop module can name. Everything else arrives as "other".
export const apps = ['excel', 'word', 'powerpoint', 'outlook', 'mailapp', 'zalo', 'teams', 'slack', 'telegram',
  'notion', 'code', 'files', 'pdf', 'notes', 'browser', 'other']
const scenes = ['invoice', 'order', 'ticket', 'crm', 'ledger', 'form', 'list', ...services]
const fields = ['amount', 'due', 'date', 'vendor', 'code', 'status', 'owner', 'recipient', 'subject',
  'attachment', 'note', 'prompt', 'body', 'cell', 'search', 'filter', 'none']
export function validContext(value) {
  const parts = typeof value === 'string' ? value.split('.') : []
  return parts.length === 2 && scenes.includes(parts[0]) && fields.includes(parts[1])
}
