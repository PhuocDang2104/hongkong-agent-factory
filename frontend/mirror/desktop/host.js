#!/usr/bin/osascript -l JavaScript
// ATOMS Mirror for macOS. Chrome starts this file for the ATOMS Mirror extension and stops it with
// the session. Every two seconds it writes which application is in front, as one of the codes below.
// Any other application is reported as "other". No titles, keys, screenshots or network access.
ObjC.import('AppKit')
const version = '1.0.0'
const known = {
  'com.microsoft.Excel': 'excel', 'com.microsoft.Word': 'word', 'com.microsoft.Powerpoint': 'powerpoint',
  'com.microsoft.Outlook': 'outlook', 'com.apple.mail': 'mailapp', 'com.vng.zalo': 'zalo',
  'com.microsoft.teams2': 'teams', 'com.microsoft.teams': 'teams', 'com.tinyspeck.slackmacgap': 'slack',
  'ru.keepcoder.Telegram': 'telegram', 'org.telegram.desktop': 'telegram', 'notion.id': 'notion',
  'com.microsoft.VSCode': 'code', 'com.apple.finder': 'files', 'com.apple.Preview': 'pdf',
  'com.adobe.Reader': 'pdf', 'com.adobe.Acrobat.Pro': 'pdf', 'com.apple.Notes': 'notes',
  'com.google.Chrome': 'browser', 'com.apple.Safari': 'browser', 'com.microsoft.edgemac': 'browser',
}
const digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
// Chrome expects a four-byte length before each message. Messages here are ASCII and under 64 bytes.
function send(message) {
  const text = JSON.stringify(message)
  const size = digits[text.length >> 2] + digits[(text.length & 3) << 4] + 'AAAA=='
  const data = $.NSMutableData.alloc.initWithBase64EncodedStringOptions(size, 0)
  data.appendData($(text).dataUsingEncoding($.NSASCIIStringEncoding))
  $.NSFileHandle.fileHandleWithStandardOutput.writeData(data)
}
function front() {
  const app = $.NSWorkspace.sharedWorkspace.frontmostApplication
  return known[app.isNil() ? '' : ObjC.unwrap(app.bundleIdentifier)] || 'other'
}
function run(argv) {
  if (argv[0] === '--check') return front() && 'ready'
  send({ version, os: 'mac' })
  for (;;) {
    send({ app: front() })
    // Running the loop also delivers the notifications that keep frontmostApplication current.
    $.NSRunLoop.currentRunLoop.runUntilDate($.NSDate.dateWithTimeIntervalSinceNow(2))
  }
}
