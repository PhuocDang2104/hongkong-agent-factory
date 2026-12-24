import {useLayoutEffect,useRef,useState,type ReactNode,type ClipboardEvent} from 'react'
import {Check,Copy} from 'lucide-react'
import {useLanguage} from '../../language'
import {ready,type Op,type State} from './model'
import {label} from './story'
import type {Room} from './room'

export type Desk={room:Room;s:State}
export function CopyButton({value,title,style}:{value:string;title:string;style?:string}){
  const {t}=useLanguage()
  const [result,done]=useState('')
  return <button className={style} type="button" title={title} onClick={async()=>{
    try{await navigator.clipboard.writeText(value);done(t('Đã sao chép','Copied'))}
    catch{done(t('Hãy chọn và sao chép','Select and copy manually'))}
    window.setTimeout(()=>done(''),1800)
  }}>{result?<Check/>:<Copy/>}{result||title}</button>
}

export function Cmd({s,room,op,children,style='',title}:Desk&{op:Op;children?:ReactNode;style?:string;title?:string}){
  const {t}=useLanguage()
  return <button type="button" className={style} title={title} data-work={op} disabled={!ready(s,op)}
    onClick={()=>room.perform(op)}>{children??label(op,t)}</button>
}

export function Copyable({data,room,op,children}: {data:string;room:Room;op?:Op;children:ReactNode}){
  const {t}=useLanguage()
  function copy(e:ClipboardEvent){
    if(!e.isTrusted)return
    e.preventDefault()
    e.clipboardData.setData('text/plain',data)
    if(op)room.perform(op)
  }
  return <span tabIndex={0} className="wk-copy" title={t('Chọn rồi nhấn Ctrl+C để sao chép','Select and use Ctrl+C to copy')}
    onCopy={copy} onKeyDown={e=>{if(e.key==='Enter'&&op)room.perform(op)}}>{children}</span>
}

// Keep the match or the computed cell visible inside its table. Avoid scrolling
// the surrounding page away from the explanation or transport controls.
export function useTableFocus(selector:string,revision:string){
  const ref=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    const box=ref.current
    const target=box?.querySelector<HTMLElement>(selector)
    if(!box||!target)return
    const reveal=()=>{
      const r=target.getBoundingClientRect(),viewport=box.getBoundingClientRect()
      const header=box.querySelector('thead')?.offsetHeight??0
      if(r.top<viewport.top+header||r.bottom>viewport.bottom)
        box.scrollTop+=r.top-viewport.top-header-6
      if(r.right>viewport.right||r.left<viewport.left)
        box.scrollLeft+=r.left-viewport.left+(r.width-box.clientWidth)/2
    }
    reveal()
    // A narrower viewport can hide the result while its explanation is visible.
    const resize=()=>{if(!box.contains(document.activeElement))reveal()}
    window.addEventListener('resize',resize)
    return ()=>window.removeEventListener('resize',resize)
  },[selector,revision])
  return ref
}
