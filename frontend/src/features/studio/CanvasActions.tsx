import { useEffect, useRef, useState, type RefObject } from 'react'
import { Maximize, Redo2, RotateCcw, Shapes, Undo2 } from 'lucide-react'
import { useLanguage } from './language'
import './canvas-actions.css'

export type CanvasHistory={undo?:()=>void;redo?:()=>void}

export function HistoryControls({undo,redo}:CanvasHistory){
  const {t}=useLanguage()
  const back=t('Hoàn tác','Undo'), forward=t('Làm lại','Redo')
  return <div className="canvas-history" role="group" aria-label={t('Lịch sử chỉnh sửa','Edit history')}>
    <button type="button" aria-label={back} title={back+' (Ctrl+Z)'} disabled={!undo}
      aria-keyshortcuts="Control+z Meta+z" onClick={undo}><Undo2/></button>
    <button type="button" aria-label={forward} title={forward+' (Ctrl+Shift+Z)'} disabled={!redo}
      aria-keyshortcuts="Control+Shift+z Meta+Shift+z Control+y" onClick={redo}><Redo2/></button>
  </div>
}

type Actions=CanvasHistory & {
  add?:()=>void; fit:()=>void; restore?:()=>void; remove?:()=>void; clear:()=>void
}

export function useCanvasActions(stage:RefObject<HTMLDivElement|null>,actions:Actions){
  const {t}=useLanguage()
  const menu=useRef<HTMLDivElement>(null)
  const [point,setPoint]=useState<{x:number;y:number}>()
  const close=()=>setPoint(undefined)
  function show(e:{clientX:number;clientY:number;preventDefault:()=>void}){
    e.preventDefault()
    actions.clear()
    const rect=stage.current?.getBoundingClientRect()
    if(rect)setPoint({x:e.clientX-rect.left,y:e.clientY-rect.top})
  }
  useEffect(()=>{
    const onKey=(e:KeyboardEvent)=>{
      if(!stage.current?.getClientRects().length||e.defaultPrevented||e.isComposing||e.altKey||
        document.querySelector('dialog[open], [aria-modal="true"]:not([aria-hidden="true"])'))return
      if(e.target instanceof Element&&e.target.closest('input, textarea, select, [contenteditable], [role="textbox"]'))return
      const key=e.key.toLowerCase()
      if(e.ctrlKey||e.metaKey){
        if(key!=='z'&&key!=='y')return
        e.preventDefault()
        close()
        const change=key==='y'||e.shiftKey?actions.redo:actions.undo
        change?.()
      }else if(key==='escape'){
        close()
        actions.clear()
      }else if((key==='delete'||key==='backspace')&&!e.repeat&&actions.remove){
        if(e.target instanceof Element&&e.target!==document.body&&!e.target.closest('.workflow-editor'))return
        e.preventDefault()
        close()
        actions.remove()
      }
    }
    const outside=(e:PointerEvent)=>{
      if(menu.current&&!menu.current.contains(e.target as Node))close()
    }
    // The HITL badge consumes key events so Enter cannot also open its parent node.
    window.addEventListener('keydown',onKey,true)
    if(point)window.addEventListener('pointerdown',outside,true)
    return ()=>{
      window.removeEventListener('keydown',onKey,true)
      window.removeEventListener('pointerdown',outside,true)
    }
  })
  const items=[
    [Shapes,t('Thêm kỹ năng','Add skill'),actions.add,''],
    [Undo2,t('Hoàn tác','Undo'),actions.undo,'Ctrl Z'],
    [Redo2,t('Làm lại','Redo'),actions.redo,'Ctrl ⇧ Z'],
    [Maximize,t('Vừa màn hình','Fit workflow'),actions.fit,''],
    [RotateCcw,t('Khôi phục mặc định','Restore defaults'),actions.restore,'']
  ] as const
  const popup=point&&<div ref={menu} role="group" aria-label={t('Tác vụ Canvas','Canvas actions')}
    className="canvas-actions" style={{left:'clamp(6px,'+point.x+'px,100% - 220px)',top:'clamp(6px,'+point.y+'px,100% - 206px)'}}>
    {items.map(([Icon,label,action,shortcut])=>
      <button type="button" key={label} disabled={!action} onClick={()=>{close();action?.()}}>
        <Icon size={16}/>{label}{shortcut&&<kbd>{shortcut}</kbd>}
      </button>)}
  </div>
  return {show,close,popup}
}
