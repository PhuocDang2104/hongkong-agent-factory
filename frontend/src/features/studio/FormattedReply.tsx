import { Children, isValidElement, useState, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import Markdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'
import raw from 'rehype-raw'
import sanitize from 'rehype-sanitize'
import math from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { useLanguage } from './language'
import { ChatDiagram } from './ChatDiagram'

// No user styles, handlers, forms or embedded resources. Sanitize before trusted math rendering.
const schema = {
  tagNames: ['p','br','b','strong','em','i','s','del','hr','blockquote','ul','ol','li','a',
    'h1','h2','h3','h4','h5','h6','code','pre','table','thead','tbody','tfoot','tr','th','td',
    'caption','sub','sup','kbd','mark'],
  attributes: {
    code: [['className', /^language-[a-z0-9_+-]+$/i, 'math-inline', 'math-display']],
    a: ['href'], ol: ['start'], td: ['align'], th: ['align'],
  },
  protocols: {href:['https','http']},
  strip: ['script','style','iframe','object','svg','math','template','form'],
}

function CodeBlock({children}:{children?: ReactNode}) {
  const { t } = useLanguage()
  const [copied, setCopied] = useState(false)
  const item = Children.toArray(children)[0]
  if (!isValidElement<{className?:string; children?:ReactNode}>(item) || typeof item.props.children !== 'string')
    return <pre>{children}</pre>
  const language = item.props.className?.match(/language-([\w+-]+)/i)?.[1]?.toLowerCase()
  const code = item.props.children.trimEnd()
  if (language === 'mermaid') return <ChatDiagram code={code}/>
  async function copy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(()=>setCopied(false),1800)
    } catch { setCopied(false) }
  }
  return <section className="reply-code">
    <header>{language || t('Văn bản','Text')}
      {navigator.clipboard && <button type="button" onClick={copy}>
        {copied ? <Check/> : <Copy/>}{copied ? t('Đã chép','Copied') : t('Sao chép','Copy')}
      </button>}
    </header>
    <pre>{children}</pre>
  </section>
}

function normalizeMath(text:string) {
  // Support both TeX and Markdown delimiters, keeping literals in code spans intact.
  return text.replace(/```[\s\S]*?```|~~~[\s\S]*?~~~|`[^`\n]*`|\\\[([\s\S]+?)\\\]|\\\((.+?)\\\)/g,
    (match, block, inline) => block ? '\n\n$$\n' + block + '\n$$\n\n' : inline ? '$' + inline + '$' : match)
}

export default function FormattedReply({text}:{text:string}) {
  const { t } = useLanguage()
  return <Markdown remarkPlugins={[remarkGfm,remarkMath]}
    rehypePlugins={[raw,[sanitize,schema],[math,{trust:false,maxExpand:300,maxSize:8,strict:'ignore'}]]}
    components={{
      pre:CodeBlock,
      table:({children})=><div className="reply-table" tabIndex={0} role="region" aria-label={t('Bảng kết quả','Response table')}>
        <table>{children}</table>
      </div>,
      a:({href,children})=>href && /^https?:\/\//i.test(href)
        ? <a href={href} rel="noopener noreferrer" target="_blank">{children}</a> : <span>{children}</span>,
    }}>{normalizeMath(text)}</Markdown>
}
