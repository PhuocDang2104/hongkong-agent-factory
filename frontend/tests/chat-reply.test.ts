import { describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { agentGuide, guideQuestion } from '../src/features/studio/agentGuide'
import { starter } from '../src/features/studio/factory'
import { desksFor, initialRecord } from '../src/features/studio/operations'
import { promptChange, radar } from '../src/features/studio/pipeline'
import { emptyChats, postMessage } from '../src/features/studio/personalChat'
import FormattedReply from '../src/features/studio/FormattedReply'

vi.mock('../src/features/studio/language',()=>({useLanguage:()=>({vi:false,t:(_:string,en:string)=>en})}))
const render = (text:string) => renderToStaticMarkup(createElement(FormattedReply,{text}))
const desk = desksFor([starter])[0]

describe('Reading a workflow',()=>{
  it.each(['explain this agent for me','What does this workflow do?', 'Giải thích agent này',
    'Can you explain this workflow?', 'Agent này hoạt động như thế nào?', 'Show me a diagram'])('%s',prompt=>{
    expect(guideQuestion(prompt)).toBe(true)
    expect(agentGuide(prompt,{desk},false)).toContain('Industry Radar')
  })
  it.each(['Build an agent for procurement','Thêm RSS','Keep only robotics','Limit to 3','Switch to a table',
    'How do I build an agent?', 'Mô tả trường ưu tiên', 'Create a skill to uppercase'])('leaves commands alone · %s',q=>{
    expect(guideQuestion(q)).toBe(false)
  })
  it('describes the actual draft, including edits, without applying or executing it',()=>{
    const record=initialRecord(desk)
    const [graph]=promptChange(radar(),'Limit to 3')
    const before=JSON.stringify({graph,record})
    const view={desk,record,graph}
    const text=agentGuide('Explain this agent for me',view,false)!
    expect(text).toContain('Limit')
    expect(text.match(/ --> /g)).toHaveLength(graph.edges.length)
    expect(agentGuide('Show me the steps',view,false)).toContain('Keep up to 3 rows')
    expect(JSON.stringify({graph,record})).toBe(before)
    expect(agentGuide('explain this agent',undefined,false)).toContain('Open an agent')
    expect(postMessage(emptyChats('en'),'Explain this agent',undefined,undefined,view)
      .history[0].turns[0].reply.text).toBe(text)
  })
})

describe('Rich replies',()=>{
  it('renders GFM, HTML tables, TeX and fenced code',()=>{
    const html=render('**Totals**\n\n|A|B|\n|---|---|\n|1|2|\n\n<table><tr><td>Test</td></tr></table>\n\n\\(x^2\\)\n\n$$\n\\frac{3}{4}\n$$\n\n```js\nconst n = 1\n```')
    expect(html.match(/<table>/g)).toHaveLength(2)
    expect(html).toContain('<strong>Totals</strong>')
    expect(html).toContain('class="katex-display"')
    expect(html).toContain('<msup>')
    expect(html).toContain('const n = 1')
  })
  it('discards active markup, external images and dangerous URLs',()=>{
    const html=render('<table onclick="bad()"><tr><td>OK</td></tr></table>\n\n<script>bad()</script>\n\n![x](https://fake.invalid/leak) [x](javascript:alert%281%29)\n\n$\\href{javascript:foo}{x}$')
    expect(html).toContain('<td>OK</td>')
    expect(html).not.toMatch(/<script|<img|onclick|href="javascript|bad\(\)/i)
  })
})
