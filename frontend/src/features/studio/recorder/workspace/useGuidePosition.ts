import {useLayoutEffect,type RefObject} from 'react'
import {isApp} from './model'
import type {Marker} from './pointerMotion'
import {followCaption} from './followCaption'

type Placement={
  coach:RefObject<HTMLDivElement|null>;visible:boolean;target?:string;line:number;app:string;human:boolean;follow?:Marker
}
const clamp=(x:number,min:number,max:number)=>Math.max(min,Math.min(x,max))

// The next click can be a toolbar command (e.g. Save). Explain the result at
// the data cell instead. Never anchor the explanation to its own handoff button.
function anchor(stage:Element,app:string,line:number,target?:string){
  const command=target&&target!=='another'?stage.querySelector('[data-work="'+target+'"]'):null
  if(target&&(isApp(target)||command?.closest('.wk-tabs')))return command
  if(app==='sheet'&&target==='save')return stage.querySelector('[data-id="F'+line+'"]')??command
  if(app==='sheets')return command?.closest('td')??stage.querySelector('[data-id="E'+line+'"]')??command
  if(app==='messages')return command?.closest('.msg-bill')??stage.querySelector('.msg-bill')
  return command?.closest('td')??command??stage.querySelector('tr[data-match=true] .db-amount')
}

export function useGuidePosition({coach,visible,target,line,app,human,follow}:Placement){
  useLayoutEffect(()=>{
    const node=coach.current
    const stage=node?.closest('.wk-stage')
    const nav=node?.closest('.wk-nav')
    if(!node||!stage||!nav||!visible||target==='another')return
    if(follow)return target?followCaption(follow,node,stage,nav,target):undefined
    const position=()=>{
      const command=target?stage.querySelector('[data-work="'+target+'"]'):null
      // A toolbar caption can cover the result on a phone. Keep the entire row readable.
      const atResult=(app==='sheets'||app==='sheet')&&innerWidth<1080&&(target==='save'||target==='forward'||target==='reverse')
      const element=(human&&!atResult&&command)||anchor(stage,app,line,target)
      const box=element?.getBoundingClientRect()
      const minY=nav.getBoundingClientRect().bottom+10
      const width=node.offsetWidth,height=node.offsetHeight
      const maxX=innerWidth-width-14,maxY=innerHeight-height-12
      let x=maxX,y=minY+12
      if(box?.width&&box.bottom>0&&box.top<innerHeight){
        x=box.left+box.width*.6-24
        y=box.bottom+(human?20:40)
        if(human&&!atResult&&box.right+24<=maxX&&box.bottom>=minY){
          x=box.right+24
          y=box.top-6
        }else if(y>maxY){
          if(box.top-height-18>=minY)y=box.top-height-18
          else if(box.left>width+26){x=box.left-width-14;y=box.top}
          else if(box.right+14<=maxX){x=box.right+14;y=box.top}
        }
      }
      node.style.left=Math.round(clamp(x,10,maxX))+'px'
      node.style.top=Math.round(clamp(y,minY,maxY))+'px'
    }
    position()
    const observer=new ResizeObserver(position)
    observer.observe(node)
    observer.observe(stage)
    const item=anchor(stage,app,line,target)
    if(item)observer.observe(item)
    window.addEventListener('scroll',position,true)
    window.addEventListener('resize',position)
    return ()=>{
      node.style.removeProperty('left')
      node.style.removeProperty('top')
      observer.disconnect()
      window.removeEventListener('scroll',position,true)
      window.removeEventListener('resize',position)
    }
  },[coach,visible,target,line,app,human,follow])
}
