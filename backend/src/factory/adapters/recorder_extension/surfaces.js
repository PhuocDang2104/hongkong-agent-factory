// Only reachable documents and open roots of the selected surface. Never cross
// an origin here. A separately granted frame runs its own copy of this script.
globalThis.atomsSurfaces=(()=>{
  // Refuse sensitive labels and matching values before they can leave the
  // isolated world, even when the destination is only extension storage.
  function privateField(text){
    return /\b(?:hk\s*id|cccd|cmnd|passport|personal[_ -]?id|full[_ -]?name|customer[_ -]?name|account[_ -]?(?:no|number)|phone|mobile)\b|họ (?:và )?tên|tên khách hàng|căn cước|hộ chiếu|身[份分]證|姓名|電話|住址|地址|電郵|密碼|驗證碼|護照/iu.test(text)
  }
  function privateValue(text,checkLabel=true){
    if(checkLabel&&privateField(text))return true
    if(/[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:password|bearer|token|secret|api.?key|otp|mật khẩu|密碼|驗證碼|姓名|地址|họ tên|full name)\s*[:：=]\s*\S/iu.test(text))return true
    const residual=text.replace(/\b(?:\d{4}-\d\d-\d\d|\d\d-\d\d-\d{4}|(?:po|pr|so|ar|ap|rf|wo|cn|dn|gr|inv|sku|req|ord|ref|txn)-\d{7,})\b(?!\s*[(（])|\b\d[\d.,]*\s*(?:VND|HKD|USD|EUR)\b/gi,'')
    return /(?:^|[^\p{L}\d])[a-z]{1,2}[- ]?\d{6} *(?:[(（] *[\da] *[)）]|[- ]?[\da](?![\p{L}\d]))|(?:^|\D)\+?\d(?:[ .()-]?\d){7,}(?!\d)/iu.test(residual)
  }
  function privateCell(el){
    const cell=el.closest('td,[role=cell],[role=gridcell]')
    const row=cell?.closest('tr,[role=row]')
    const grid=row?.closest('table,[role=grid],[role=table]')
    if(!grid)return false
    const ix=[...row.querySelectorAll('td,th,[role=rowheader],[role=cell],[role=gridcell]')].indexOf(cell)
    const header=grid.rows?.[0]?.cells[ix]
    const column=grid.querySelectorAll('thead tr:last-child th,[role=columnheader]')[ix]??(header?.tagName==='TH'?header:null)
    return !!column&&privateField(column.innerText)
  }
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
  return {roots,same,all,visible,point,focused,privateField,privateValue,privateCell}
})()
