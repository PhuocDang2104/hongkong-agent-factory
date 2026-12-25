import type {ReactNode,Ref} from 'react'
import {ArrowUp} from 'lucide-react'
import {useLanguage} from './language'

type Props={
  input:Ref<HTMLTextAreaElement>;draft:string;write:(value:string)=>void;submit:()=>void
  busy:boolean;blank?:boolean;children:ReactNode;demo?:boolean;pip?:boolean;readOnly?:boolean
}
export function QueryComposer({input,draft,write,submit,busy,blank,children,demo,pip,readOnly}:Props){
  const {t}=useLanguage()
  return <form
    className="compose"
    onSubmit={(e) => {
      e.preventDefault()
      submit()
    }}
  >
    <textarea
      ref={input}
      data-work={demo?'compose':undefined}
      aria-label={pip?t('Nhắn cho Pip','Message Pip'):t('Nhắn cho Query', 'Message Query')}
      rows={3}
      maxLength={16_000}
      readOnly={readOnly}
      value={draft}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
          e.preventDefault()
          submit()
        }
      }}
      onChange={(e) => write(e.target.value)}
      placeholder={
        blank ? t('Mô tả việc bạn muốn tự động hóa…', 'Describe your automation…')
          : t('Bạn muốn hỏi hay thay đổi điều gì?', 'Ask about this workflow or request a change…')
      }
    />
    <div className="row query-inputs">
      {children}
      <button className="send" data-work={demo?'prompt':undefined} aria-label={t('Gửi tin nhắn', 'Send message')} disabled={!draft.trim() || busy}>
        <ArrowUp />
      </button>
    </div>
  </form>
}
