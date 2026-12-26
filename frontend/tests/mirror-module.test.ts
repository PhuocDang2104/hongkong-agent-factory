import { createHash } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
import { describe, expect, it } from 'vitest'
import manifest from '../mirror/chrome/manifest.json'
import { extensionId as packedId, extensionZip, macInstaller, windowsInstaller } from '../mirror/pack'
// @ts-expect-error The extension runs as plain modules in Chrome.
import * as extension from '../mirror/chrome/patterns.js'
// @ts-expect-error The extension runs as plain modules in Chrome.
import { locate, spotName } from '../mirror/chrome/places.js'
// @ts-expect-error The extension runs as plain modules in Chrome.
import * as summary from '../mirror/chrome/summary.js'
// @ts-expect-error The extension runs as plain modules in Chrome.
import { actions, apps, services, validContext } from '../mirror/chrome/vocabulary.js'
import { extensionId, outdated, type Report } from '../src/features/studio/mirror/bridge'
import { place, step } from '../src/features/studio/mirror/labels'
import { desktopChrome } from '../src/features/studio/mirror/visit'

type Row = { at: number; epoch: number; tab: number; service: string; action: string; tag: string; context: string }
const start = 1_800_000_000_000
// Each entry is seconds from the start, tab, step and an optional case.
const rows = (list: [number, number, string, string?, number?][]): Row[] => list.map(([at, tab, code, tag = '', epoch = 0]) => {
  const [service, action] = code.split('.')
  return { at: start + at * 1000, epoch, tab, service, action, tag, context: 'form.none' }
})
const copyTwice = rows([[0, 1, 'mail.copy'], [5, 2, 'sheet.paste'], [60, 1, 'mail.copy'], [66, 2, 'sheet.paste']])

describe('Mirror package', () => {
  it('uses the ID that Chrome derives from the public key', () => {
    const hash = createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest('hex').slice(0, 32)
    const id = [...hash].map(c => 'abcdefghijklmnop'[parseInt(c, 16)]).join('')
    expect([extensionId, packedId()]).toEqual([id, id])
  })
  it('puts every file named by the extension at the top of the ZIP', () => {
    const files = unzipSync(extensionZip())
    const names = Object.keys(files)
    expect(names.some(name => name.includes('/'))).toBe(false)
    const text = (name: string) => new TextDecoder().decode(files[name])
    expect(JSON.parse(text('manifest.json')).version).toBe(manifest.version)
    const used = names.filter(n => /\.(js|html|json)$/.test(n)).flatMap(n =>
      [...text(n).matchAll(/(?:from '\.\/|src="|href="|files: \[|"(?:default_popup|service_worker|\d+)": ")([\w.-]+)/g)].map(m => m[1]))
    expect(names).toEqual(expect.arrayContaining(used.filter(name => /\.\w+$/.test(name))))
    expect(names).toEqual(expect.arrayContaining(['observer.js', 'semantics.js', 'icon.png', 'popup.html', 'worker.js']))
  })
  it('only answers the ATOMS sites', () => {
    expect(manifest.externally_connectable.matches).toEqual([
      'https://atoms-vnpt.duckdns.org/*', 'https://vnpt-agent-factory.34-87-189-25.sslip.io/*'])
    expect(manifest.incognito).toBe('not_allowed')
  })
  it('fills both installers with the module and this extension ID', () => {
    const [mac, win] = [macInstaller(), windowsInstaller()]
    for (const text of [mac, win]) {
      expect(text).toContain('chrome-extension://' + extensionId + '/')
      expect(text).not.toMatch(/__\w+__/)
    }
    expect(mac).toContain('frontmostApplication')
    // cmd.exe needs CRLF. A here-string must close exactly once, after the module.
    expect(win.replace(/\r\n/g, '')).not.toContain('\n')
    expect(win.split('\r\n').filter(line => line.startsWith("'@"))).toEqual(["'@"])
    expect(win.split('#INSTALL#')).toHaveLength(2)
  })
  it('installs nothing from a download that was cut short', () => {
    const folder = mkdtempSync(join(tmpdir(), 'mirror-'))
    try {
      const text = macInstaller()
      writeFileSync(join(folder, 'mac.sh'), text.slice(0, text.lastIndexOf('install "$@"')))
      expect(text.trim().endsWith('install "$@"')).toBe(true)
      expect(spawnSync('bash', ['-n', join(folder, 'mac.sh')]).status).toBe(0)
    } finally { rmSync(folder, { recursive: true }) }
  })
})

describe('Mirror patterns', () => {
  it('finds a copy between tabs that repeats', () => {
    expect(extension.patterns(copyTwice)).toEqual([{ steps: ['mail.copy', 'sheet.paste'], count: 2, cases: 0 }])
  })
  it('only labels a pattern with the field types used by successful matching steps', () => {
    const list = rows([
      [0, 1, 'mail.copy'], [5, 2, 'sheet.paste'], [6, 2, 'sheet.error'],
      [20, 1, 'mail.copy'], [24, 2, 'sheet.paste'], [25, 2, 'sheet.save'],
      [40, 1, 'mail.copy'], [44, 2, 'sheet.paste'],
    ])
    const contexts = ['invoice.vendor', 'sheet.cell', 'sheet.none',
      'invoice.due', 'sheet.amount', 'sheet.owner', 'invoice.due', 'sheet.value-123']
    expect(extension.patterns(list.map((row, i) => ({ ...row, context: contexts[i] })))).toEqual([
      { steps: ['mail.copy', 'sheet.paste'], count: 2, cases: 0, fields: ['due', 'amount'] },
    ])
  })
  it('does not call these repeated', () => {
    const once = copyTwice.slice(0, 2)
    const sameTab = copyTwice.map(r => ({ ...r, tab: 1 }))
    const slow = rows([[0, 1, 'mail.copy'], [130, 2, 'sheet.paste'], [300, 1, 'mail.copy'], [440, 2, 'sheet.paste']])
    const failed = rows([[0, 1, 'mail.copy'], [5, 2, 'sheet.paste'], [6, 2, 'sheet.error'], [60, 1, 'mail.copy'], [66, 2, 'sheet.paste'], [67, 2, 'sheet.error']])
    const paused = rows([[0, 1, 'mail.copy', '', 0], [5, 2, 'sheet.paste', '', 1], [60, 1, 'mail.copy', '', 1], [66, 2, 'sheet.paste', '', 2]])
    const otherCase = rows([[0, 1, 'mail.copy', 'a'], [5, 2, 'sheet.paste', 'b'], [60, 1, 'mail.copy', 'c'], [66, 2, 'sheet.paste', 'd']])
    for (const list of [once, sameTab, slow, failed, paused, otherCase]) expect(extension.patterns(list)).toEqual([])
  })
  it('counts the cases behind a longer routine', () => {
    const run = (at: number, tag: string): [number, number, string, string][] =>
      [[at, 1, 'crm.search', tag], [at + 4, 1, 'crm.edit', tag], [at + 9, 1, 'crm.save', tag]]
    expect(extension.patterns(rows([...run(0, 'a'), ...run(60, 'b')])))
      .toEqual([{ steps: ['crm.search', 'crm.edit', 'crm.save'], count: 2, cases: 2 }])
    const withStatus = rows([...run(0, 'a'), ...run(60, 'b')])
      .map(row => row.action === 'edit' ? { ...row, context: 'crm.status' } : row)
    expect(extension.patterns(withStatus)[0].fields).toEqual(['status'])
  })
  it('shows only the latest 40 step codes in order, without case aliases, fields or tab IDs', () => {
    const list = Array.from({ length: 42 }, (_, i) => ({
      ...copyTwice[0], at: start + i * 1000, tab: 24, tag: 'case-a', context: 'invoice.vendor',
      action: i < 2 ? 'search' : i === 2 ? 'open' : i === 41 ? 'save' : 'edit',
    }))
    const report: Report = summary.summarize({ started: start }, list, [])
    expect(report.recent).toEqual(['mail.open', ...Array(38).fill('mail.edit'), 'mail.save'])
    expect(JSON.stringify(report)).not.toMatch(/case-a|invoice\.vendor/)
  })
  it('sums applications and links them with websites without exposing rows', () => {
    const minute = 60000
    const segments = [0, 1, 2].flatMap(i => [
      ['zalo', start + i * 2 * minute, start + (i * 2 + 1) * minute, 0],
      ['excel', start + (i * 2 + 1) * minute, start + (i * 2 + 2) * minute, 0]])
    const report: Report = summary.summarize({ started: start, ended: start + 9 * minute }, copyTwice, segments)
    expect(report.apps).toEqual({ zalo: 3, excel: 3 })
    expect(report.switches).toContainEqual({ between: ['excel', 'zalo'], count: 5 })
    expect(report.sites).toEqual({ mail: 2, sheet: 2 })
    expect(Object.keys(report).sort()).toEqual(['apps', 'ended', 'errors', 'patterns', 'recent', 'schema', 'sites', 'started', 'steps', 'switches', 'tabs'])
  })
  const book = 'https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdefg/edit'
  it('keeps the link of a file, its name and its sheet', () => {
    expect(locate('sheet', book + '?usp=sharing&authuser=0#gid=42', 'Hoa_don_thang_12 - Google Trang tính', 'Đầu “vào”\n'))
      .toEqual({ link: book + '#gid=42', name: 'Hoa_don_thang_12', sheet: 'Đầu vào' })
    expect(locate('sheet', book + '?gid=7#gid=7', 'Q1 - Q2 “plan”\n - Google Sheets', undefined))
      .toEqual({ link: book + '#gid=7', name: 'Q1 - Q2 plan', sheet: '' })
    expect(locate('sheet', 'https://contoso.sharepoint.com/:x:/r/Doc.aspx?sourcedoc=%7BAB12%7D&file=Theo_doi.xlsx&wdSession=x', 'Theo_doi.xlsx', 'Sheet1'))
      .toEqual({ link: 'https://contoso.sharepoint.com/:x:/r/Doc.aspx?sourcedoc=%7BAB12%7D&file=Theo_doi.xlsx', name: 'Theo_doi.xlsx', sheet: 'Sheet1' })
    expect(locate('drive', 'https://drive.google.com/drive/folders/1AbC234?token=x', 'Lương tháng 12 - Google Drive', ''))
      .toEqual({ link: 'https://drive.google.com/drive/folders/1AbC234', name: '', sheet: '' })
  })
  it('drops record numbers, people, searches and secrets from other links', () => {
    const link = (service: string, url: string) => locate(service, url, 'Nguyễn Văn A - 0912345678', 'x')
    const only = (link: string) => ({ link, name: '', sheet: '' })
    expect(link('mail', 'https://mail.google.com/mail/u/0/#inbox/FMfcgzQ')).toEqual(only('https://mail.google.com/mail/u/0/'))
    expect(link('invoice', 'https://erp.example/invoices/INV-1042/edit?q=An')).toEqual(only('https://erp.example/invoices'))
    expect(link('web', 'https://user:pw@erp.example/users/a%40b.example/orders')).toEqual(only('https://erp.example/users'))
    expect(link('web', 'https://erp.example/reset/' + 'k'.repeat(48))).toEqual(only('https://erp.example/reset'))
    expect(locate('sheet', 'https://excel.example/' + 'a'.repeat(600), 'x', '')).toBeNull()
  })
  it('names a column or field, never a person, a record or a cell value', () => {
    expect(['C7', 'B2:D9', 'B:B', 'AA10', 'Nhà cung cấp *'].map(v => spotName('sheet', v))).toEqual(['C', 'B:D', 'B', 'AA', 'Nhà cung cấp'])
    expect(spotName('web', 'Số tiền:')).toBe('Số tiền')
    for (const [service, value] of [['web', 'C7'], ['sheet', '3R x 2C'], ['sheet', '12L × 4C'], ['doc', 'Nội dung tài liệu'], ['chat', 'Nhắn tới Lan'], ['mail', 'To Lan'], ['web', 'INV 10422'], ['web', 'lan@a.example'], ['web', null]])
      expect(spotName(service, value)).toBe('')
  })
  const place = (name: string, sheet = '') => ({ link: 'https://docs.example/' + name, name, sheet })
  it('tells one full pass with its columns in order, and never puts names in a report', () => {
    const [from, to] = [place('Nguon', 'Vào'), place('Dich', 'Ra')]
    const list: object[] = []
    let at = start
    const add = (tab: number, action: string, spot = '') => list.push({ at: at += 4000, epoch: 0, tab, service: 'sheet', action, tag: '', context: 'sheet.cell', place: tab === 1 ? from : to, spot })
    for (let pass = 0; pass < 4; pass++) {
      add(1, 'focus'); add(1, 'filter')
      for (const [a, b] of [['B', 'C'], ['D', 'D'], ['F', 'E']]) { add(1, 'copy', a); add(2, 'focus'); add(2, 'paste', b); add(1, 'click') }
      add(2, 'save')
    }
    const found = extension.context(list, ['sheet.copy', 'sheet.paste'])
    expect([found.source, found.target]).toEqual([[from], [to]])
    expect(found.moves).toEqual([{ from: 'B', to: 'C', count: 4 }, { from: 'D', to: 'D', count: 4 }, { from: 'F', to: 'E', count: 4 }])
    expect(found.routine.map((s: { action: string; spot: string }) => (s.action + ' ' + s.spot).trim()))
      .toEqual(['filter', 'copy B', 'paste C', 'copy D', 'paste D', 'copy F', 'paste E', 'save'])
    // The sequence gained a save after the analysis, so only its start still matches.
    expect(extension.context(list, ['sheet.copy', 'sheet.paste', 'sheet.save']).target).toEqual([to])
    expect(extension.context(list, ['mail.copy', 'sheet.paste'])).toEqual({ source: [], target: [], moves: [], routine: [] })
    expect(JSON.stringify(summary.summarize({ started: start }, list, []))).not.toMatch(/docs\.example|Nguon|Dich|"spot"/)
  })
  it('puts the most used place first', () => {
    const [a, b, c, other] = ['Nguon A', 'Dich', 'Nguon B', 'Khac'].map(name => place(name))
    const list = rows([[0, 1, 'sheet.copy'], [5, 2, 'sheet.paste'], [60, 3, 'sheet.copy'], [66, 2, 'sheet.paste'], [70, 4, 'chat.open'],
      [120, 3, 'sheet.copy'], [126, 2, 'sheet.paste']]).map((row, i) => ({ ...row, place: [a, b, c, b, other, c, b][i] }))
    const found = extension.context(list, ['sheet.copy', 'sheet.paste'])
    expect([found.source, found.target]).toEqual([[c, a], [b]])
  })
  it('refuses labels an observer should never send', () => {
    expect(validContext('invoice.amount')).toBe(true)
    for (const value of ['Nguyen Van A', 'invoice.amount.1200', 'invoice', 'invoice.anything', null, 12]) expect(validContext(value)).toBe(false)
  })
})

describe('Mirror page', () => {
  it('names every code in both languages', () => {
    // A code without a label would show up as itself. "chat" is the same word in Vietnamese.
    for (const code of [...services, ...apps, 'idle'].filter(c => c !== 'chat')) expect(place(code, true)).not.toBe(code)
    for (const action of actions) expect(step('mail.' + action, true)).not.toMatch(new RegExp('^' + action + ' '))
    expect(step('mail.copy', true)).toBe('sao chép trong email')
  })
  it('offers an update only when the site is newer', () => {
    expect([outdated('1.0.0', '1.0.0'), outdated('1.0.0', '1.0.1'), outdated('1.9.0', '1.10.0'), outdated('2.0.0', '1.9.9'), outdated('1.0', '1.0.0')])
      .toEqual([false, true, true, false, false])
  })
  it('starts first visits with setup only where Chrome can install it', () => {
    const chrome = (os: string, extra = '') => `Mozilla/5.0 (${os}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36${extra}`
    expect(desktopChrome(chrome('Macintosh; Intel Mac OS X 10_15_7'))).toBe(true)
    expect(desktopChrome(chrome('Windows NT 10.0; Win64; x64'))).toBe(true)
    for (const agent of [chrome('Windows NT 10.0', ' Edg/143.0.0.0'), chrome('Windows NT 10.0', ' OPR/120.0'),
      'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 CriOS/143.0 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15'])
      expect(desktopChrome(agent)).toBe(false)
  })
})
