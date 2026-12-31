// Only reachable documents and open roots of the selected surface. Never cross
// an origin here. A separately granted frame runs its own copy of this script.
globalThis.atomsSurfaces=(()=>{
  function visible(el){
    if(!el?.isConnected||el.closest('[hidden],[inert],[aria-hidden=true]'))return false
    return !!el.getClientRects().length&&el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})
  }
  function roots(){
    const list=[]
    function visit(root,path,depth){
      if(depth>12||list.length>=128)throw Error('limit')
      list.push({root,path,url:root.URL})
      let shadow=0,frame=0
      for(const el of root.querySelectorAll('*')){
        if(el.shadowRoot){
          const key=path+'/s'+shadow+++'-'+el.localName
          if(!el.closest('[hidden],[inert],[aria-hidden=true]'))visit(el.shadowRoot,key,depth+1)
        }
        if(el.localName!=='iframe')continue
        const key=path+'/f'+frame++
        const doc=el.contentDocument
        if(!doc?.body||!visible(el))continue
        const url=new URL(doc.URL)
        if(url.origin!==location.origin&&!['about:srcdoc','about:blank'].includes(doc.URL))continue
        if(/(?:^|[/.-])(login|signin|checkout|payment|billing|auth|banking|password)(?:[/.-]|$)/i.test(url.pathname))continue
        visit(doc,key,depth+1)
      }
    }
    visit(document,'',0)
    return list
  }
  function same(before,after){
    return before.length===after.length&&before.every(({root,path,url},i)=>
      root===after[i].root&&path===after[i].path&&url===after[i].url)
  }
  function all(scopes,selector){
    return scopes.flatMap(({root})=>Array.from(root.querySelectorAll(selector)))
  }
  function focused(el){
    while(el){
      const root=el.getRootNode()
      if(root.activeElement!==el)return false
      if(root===document)return true
      el=root.host||root.defaultView?.frameElement
    }
    return false
  }
  // Hit-test the point at each shadow and frame boundary. The final point is
  // in top-document CSS pixels for Chrome's DOM.getNodeForLocation.
  function point(el){
    if(!visible(el))return
    const rect=el.getBoundingClientRect(),win=el.ownerDocument.defaultView
    if(rect.bottom<=0||rect.right<=0||rect.top>=win.innerHeight||rect.left>=win.innerWidth)return
    let x=(Math.max(0,rect.left)+Math.min(win.innerWidth,rect.right))/2
    let y=(Math.max(0,rect.top)+Math.min(win.innerHeight,rect.bottom))/2
    while(el){
      const root=el.getRootNode()
      const hit=root.elementFromPoint(x,y)
      if(!hit||hit!==el&&!el.contains(hit))return
      if(root===document)return {x:Math.floor(x),y:Math.floor(y)}
      if(root.host){el=root.host;continue}
      el=root.defaultView?.frameElement
      if(!visible(el))return
      const box=el.getBoundingClientRect()
      x=box.left+(x+el.clientLeft)*box.width/el.offsetWidth
      y=box.top+(y+el.clientTop)*box.height/el.offsetHeight
    }
  }
  return {roots,same,all,visible,point,focused}
})()
