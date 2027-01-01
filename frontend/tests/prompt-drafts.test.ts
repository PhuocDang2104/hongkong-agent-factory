import {describe,expect,it,vi} from 'vitest'
import {PromptDrafts} from '../src/features/studio/assistant/promptDrafts'

describe('Pip unsent text',()=>{
  it('isolates the current tab, updates voice input and removes only the sent draft',()=>{
    const session=new PromptDrafts()
    const otherTab=new PromptDrafts()
    session.write('one','Line one')
    session.write('two','Second thread')
    session.write('one',value=>value+'\nLine two')
    expect(session.read('one')).toBe('Line one\nLine two')
    expect(otherTab.read('one')).toBe('')
    session.write('one','')
    expect(session.read('one')).toBe('')
    expect(session.read('two')).toBe('Second thread')
  })
  it('revokes all drafts on sign-out, including those without a mounted composer',()=>{
    const session=new PromptDrafts()
    const notify=vi.fn()
    const unsubscribe=session.subscribe(notify)
    session.write('one','A')
    session.write('one','A')
    unsubscribe()
    session.write('two','B')
    session.clear()
    expect(notify).toHaveBeenCalledTimes(1)
    expect([session.read('one'),session.read('two')]).toEqual(['',''])
  })
})
