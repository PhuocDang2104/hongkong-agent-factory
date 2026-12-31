import { describe, expect, it } from 'vitest'
import {
  deleteChat, emptyChats, newChat, postMessage, promptLimit, restoreChats,
  updateDraft, type PersonalChats,
} from '../src/features/studio/personalChat'

function selected(chats: PersonalChats) {
  return chats.history.find(chat => chat.id === chats.selected)!
}

function answer(chats: PersonalChats, prompt: string) {
  return selected(postMessage(chats, prompt)).turns.at(-1)!.reply
}

describe('Personal assistant', () => {
  it('keeps drafts and follow-up context within a conversation across reloads', () => {
    const first = updateDraft(postMessage(emptyChats('en'), 'Call me Fox'), 'Draft one')
    const second = updateDraft(newChat(first), 'Draft two')
    expect(selected(second).turns).toEqual([])
    expect(answer(second, 'What is my name?').text).not.toContain('Fox')
    const resumed = restoreChats(JSON.stringify({ ...second, selected: first.selected }), 'vi')
    expect(resumed.language).toBe('en')
    expect(selected(resumed).draft).toBe('Draft one')
    expect(answer(resumed, 'What is my name?').text).toContain('Fox')
    const remaining = deleteChat(resumed)
    expect(selected(remaining).draft).toBe('Draft two')
    expect(remaining.history).toHaveLength(1)
    expect(deleteChat(remaining)).toEqual(emptyChats('en'))
  })

  it('rejects malformed histories and blank or oversized messages', () => {
    const chats = emptyChats('en')
    for (const raw of [null, '{', '{"history":42}', JSON.stringify({ ...chats, selected: 7 })])
      expect(restoreChats(raw, 'en')).toEqual(chats)
    expect(postMessage(chats, '  ')).toBe(chats)
    expect(postMessage(chats, 'a'.repeat(promptLimit + 1))).toBe(chats)
    expect(newChat(chats).history).toHaveLength(1)
    const sent = postMessage(updateDraft(chats, 'Hello'), 'Hello')
    expect(selected(sent).draft).toBe('')
    expect(selected(sent).turns).toHaveLength(1)
  })

  it('keeps the interface language for replies and preserves the original notes', () => {
    const pending = postMessage(emptyChats('en'), 'Tóm tắt')
    const notes = postMessage(pending, 'Test audio\nOpen slides\nTest audio')
    const reply = selected(notes).turns.at(-1)!.reply
    expect(reply.language).toBe('en')
    expect(reply.text).toBe('Key points\n• Test audio\n• Open slides')
    expect(answer(notes, 'Draft an email').text).toContain('Hi team,')
    expect(answer(notes, 'Ngắn hơn').text).toBe('Test audio')
    expect(answer(emptyChats('en'), 'Danh sách: thử mic, mở slide').text).toBe('☐ thử mic\n☐ mở slide')
  })

  it('suggests a timed rehearsal, performs simple arithmetic and never claims to schedule', () => {
    const chats = emptyChats('en')
    expect(answer(chats, 'Plan a 60-minute pitch rehearsal').text).toContain('50–60 min')
    expect(answer(chats, 'Tính 15% của 200').text).toBe('30')
    expect(answer(chats, '9 / 0').text).not.toContain('Infinity')
    expect(answer(chats, 'Nhắc tôi lúc 9 giờ').text).toContain('cannot send notifications')
  })

  it('explains where to work in the factory without creating any agent or skill', () => {
    const chats = emptyChats('en')
    expect(answer(chats, 'Call me Minh Quân').text).toContain('Hi Minh Quân!')
    expect(answer(chats, 'Where is Activity?').text).toContain('Archive')
    expect(answer(chats, 'Cách tạo kỹ năng').text).toContain('Create skill')
    expect(answer(chats, 'Skills/Tools').text).toContain('Use in Query')
    expect(answer(chats, 'How do I build an agent?').text).toContain('New agent')
    expect(answer(chats, 'OCR').text).toContain('off in the public demo')
    expect(chats).toEqual(emptyChats('en'))
  })
})
