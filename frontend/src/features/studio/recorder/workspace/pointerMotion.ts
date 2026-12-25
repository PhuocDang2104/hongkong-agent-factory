import type {RefObject} from 'react'

export type Marker=RefObject<HTMLDivElement|null>
export type Gesture='click'|'grab'|'drop'|'none'
export const flightMs=620
export const pressMs=106

// Split only the stationary part of a step. The release commits the action,
// with equal time to read the instruction and the result on either side.
export function clickTime(duration:number,speed:number){
  const rate=Math.max(1,speed)
  const flight=flightMs/rate
  return Math.min(duration,Math.max(flight+pressMs/rate,(duration+flight)/2))
}

// The release stays on the original hit point even when a tab or the cursor
// itself is replaced by the next action.
function ripple(node:HTMLDivElement){
  const {left,top}=node.getBoundingClientRect()
  const ring=document.createElement('i')
  ring.className='wk-click-ring'
  ring.setAttribute('aria-hidden','true')
  Object.assign(ring.style,{left:left+'px',top:top+'px',color:getComputedStyle(node).color})
  document.body.append(ring)
  const pulse=ring.animate([
    {opacity:.96,transform:'scale(.25)'},
    {opacity:0,transform:'scale(1)'},
  ],{duration:295,easing:'cubic-bezier(.16,.6,.43,1)'})
  pulse.onfinish=pulse.oncancel=()=>ring.remove()
}

// Both timers share the original deadline. Click feedback must never dispatch
// a command of its own, or defer the real action until a CSS animation ends.
export function scheduleStep(marker:Marker,ms:number,advance:()=>void,gesture:Gesture='click',speed=1){
  const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches
  let held:HTMLDivElement|null=null
  const down=()=>{
    const node=marker.current
    if(!node||!motion()||node.closest('.studio.still')||getComputedStyle(node).visibility==='hidden')return
    held=node
    node.setAttribute('data-pressed','')
  }
  if(gesture==='drop')down()
  const press=gesture==='grab'||gesture==='click'?window.setTimeout(down,Math.max(0,ms-pressMs/speed)):undefined
  const timer=window.setTimeout(()=>{
    if(held&&held===marker.current&&gesture!=='grab'){
      held.removeAttribute('data-pressed')
      if(motion()&&held.getClientRects().length)ripple(held)
    }
    advance()
  },ms)
  return ()=>{
    clearTimeout(press)
    clearTimeout(timer)
    held?.removeAttribute('data-pressed')
  }
}
