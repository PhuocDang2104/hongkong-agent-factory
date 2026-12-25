import type {Marker} from './pointerMotion'

const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(n,max))
const captionLeft=(x:number,width:number)=>clamp(x+16,12,innerWidth-width-12)

// Only the recorded user has a moving caption. Sample the rendered tip rather
// than the destination, including on the first frame, resize or auto-scroll.
export function followCaption(marker:Marker,coach:HTMLElement,stage:Element,nav:Element,target:string){
  let frame=0
  const command=stage.querySelector('[data-work="'+target+'"]')
  const row=stage.querySelector('.wk-current')
  function schedule(){
    if(!frame)frame=requestAnimationFrame(position)
  }
  function position(){
    frame=0
    const cursor=marker.current
    if(!cursor||cursor.style.visibility!=='visible'||!cursor.getClientRects().length){
      delete coach.dataset.follow
      return
    }
    const tip=cursor.getBoundingClientRect()
    const moving=cursor.getAnimations().some(a=>a instanceof CSSTransition&&
      (a.transitionProperty==='left'||a.transitionProperty==='top')&&a.playState==='running')
    if(moving){
      // A compact speech bubble travels with the tip. Keep all text hidden.
      coach.dataset.follow='moving'
      coach.style.left=captionLeft(tip.left,30)+'px'
      coach.style.top=(tip.top+56<innerHeight?tip.top+28:tip.top-35)+'px'
      schedule()
      return
    }

    // Protect the full current row, including when the click is on a toolbar
    // above it. On other screens keep the source message or record readable.
    const source=row??command?.closest('tr,.msg-bill,.ss-r-details')??command
    const box=source?.getBoundingClientRect()
    const width=coach.offsetWidth,height=coach.offsetHeight
    const top=nav.getBoundingClientRect().bottom+10,bottom=innerHeight-height-12
    const below=Math.max(tip.top+48,(box?.bottom??0)+22,top)
    const above=Math.min(tip.top-30,box?.top??tip.top)-height-16
    const y=below<=bottom?below:above>=top?above:tip.top>innerHeight/2?tip.top-height-36:below
    coach.style.left=captionLeft(tip.left,width)+'px'
    coach.style.top=clamp(y,top,bottom)+'px'
    coach.dataset.follow='ready'
  }
  // The pointer ref is assigned after the guide mounts in the same commit.
  schedule()
  const resize=new ResizeObserver(schedule)
  resize.observe(coach)
  resize.observe(stage)
  if(row)resize.observe(row)
  if(command)resize.observe(command)
  window.addEventListener('resize',schedule)
  window.addEventListener('scroll',schedule,true)
  return ()=>{
    cancelAnimationFrame(frame)
    resize.disconnect()
    window.removeEventListener('resize',schedule)
    window.removeEventListener('scroll',schedule,true)
    delete coach.dataset.follow
    coach.style.removeProperty('left')
    coach.style.removeProperty('top')
  }
}
