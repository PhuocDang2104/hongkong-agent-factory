// Live observations only. Validate the field before reading its committed value and never
// copy user-controlled labels, option text or selectors into the channel.
(() => {
  if(globalThis.atomsLiveFields)return
  const manifest=chrome.runtime.getManifest()
  const view=new URL(location.href).searchParams.get('view')
  const practice=manifest.host_permissions.includes(location.protocol+'//'+location.hostname+'/*')&&
    (location.protocol==='https:'?!location.port:['8104','8080'].includes(location.port))&&
    location.pathname==='/'&&['recorder','workspace'].includes(view)
  const tables=new Set('incidents services batches requests vendors orders quotes feeds'.split(' '))
  const columns=new Set(('code service impact acknowledged title owner tier recovery lag platform valueDate rows '+
    'expectedRows amount declared vendor costCentre expense budget currency name review validTo request invoice '+
    'billed channel topic date publisher').split(' '))
  const states=new Set('outage degraded open closed pending active inactive done'.split(' '))
  const number='-?(?:0|[1-9][0-9]{0,7})(?:[.,][0-9]{1,6})?'
  const cell='[A-P](?:100|[1-9][0-9]?)'
  const term='(?:'+cell+'|'+number+')'
  const numeric=new RegExp('^'+number+'$')
  const coordinate=new RegExp('^'+cell+'$')
  const formula=new RegExp('^=(?:'+term+'(?:[+*/-]'+term+'){1,6}|(?:SUM|AVERAGE|MIN|MAX|COUNT)\\('+cell+':'+cell+'\\))$')
  const code=/^(?:HD|PO|INC)-[0-9]{1,5}$/
  const normalize=s=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/đ/g,'d')
    .replace(/[^a-z0-9]+/g,' ').trim()
  const privateName=/password|passcode|secret|token|credit|debit|card|bank|billing|iban|swift|account|routing|expiry|security|credential|authentic|one time|verification|private key|api key|phone|mobile|e mail|email|address|birth|passport|tax id|mat khau|mat ma|ma xac|ma bao mat|bao mat|tai khoan|ngan hang|so the|can cuoc|ma so thue|dien thoai|dia chi|ngay sinh|\b(?:pin|otp|cc|cvv|cvc|pan|ssn|cccd|cmnd|mfa|2fa|cpf|dob|totp)\b/
  function blocked(el,label){
    if(el.matches(':disabled,[readonly],[aria-hidden=true]')||el.closest('[hidden],[inert],[aria-hidden=true]')||
       !el.getClientRects().length||getComputedStyle(el).visibility!=='visible')return true
    if(el.form?.querySelector('input[type=password],[autocomplete="one-time-code"],[autocomplete^="cc-"]'))return true
    const related=['aria-labelledby','aria-describedby'].flatMap(attr=>
      (el.getAttribute(attr)||'').split(/\s+/).slice(0,4).map(id=>document.getElementById(id)?.textContent))
    const meta=[label,el.name,el.id,el.autocomplete,el.placeholder,el.title,el.inputMode,el.dataset.testid,
      el.dataset.field,el.dataset.column,el.closest('fieldset')?.querySelector('legend')?.textContent,
      el.form?.name,el.form?.id,el.form?.getAttribute('aria-label'),...related,
      ...[...(el.labels||[])].map(l=>l.textContent)].join(' ')
    return meta.length>1024||privateName.test(normalize(meta))
  }
  function binding(el,column){
    const form=el.form
    if(!practice||!form?.matches('.lr-config')||!tables.has(form.dataset.table))return
    const step=Number(form.dataset.step)
    if(!Number.isInteger(step)||step<0||step>9||!columns.has(column))return
    return {table:form.dataset.table,column,step}
  }
  function detail(el,target,control){
    const label=normalize(target.label)
    const form=practice&&el.form?.matches('.lr-config')?el.form.dataset:undefined
    const context=binding(el,form?.column)
    if(target.kind==='check'){
      const checked=String(el.checked)
      if(/^(urgent|high priority|uu tien)$/.test(label))return {field:'urgent',value:checked}
      if(/^(enabled|bat)$/.test(label))return {field:'enabled',value:checked}
      const selected=form?.skill==='select'&&binding(el,target.label)
      if(selected)return {field:'selected',value:checked,...selected}
      return
    }
    if(target.kind==='select'){
      if(!['table','column','operator','order'].includes(control)&&
        !/^(team|nhom xu ly|status|trang thai)$/.test(label))return
      const value=el.value
      if(control==='table'&&tables.has(value))return {field:'table',value}
      if(control==='column'&&columns.has(value))return {field:'column',value}
      if(control==='operator'){
        if(['=','!=','>','>=','<','<=','contains'].includes(value))return {field:'comparison',value,...context}
        if(['+','-','*','/','sum','avg','min','max','count'].includes(value))return {field:'operator',value,...context}
      }
      if(control==='order'&&['asc','desc'].includes(value))return {field:'order',value}
      if(/^(team|nhom xu ly)$/.test(label)&&['ops','data','support'].includes(value))return {field:'team',value}
      if(/^(status|trang thai)$/.test(label)&&states.has(value))return {field:'status',value}
      return
    }
    if(target.kind!=='fill'||el.localName!=='input'||!['number','text'].includes(el.type)||
        (el.autocomplete&&!['on','off'].includes(el.autocomplete)))return
    if(form&&control==='value'){
      if(form.skill==='take')return /^[1-9][0-9]{0,4}$/.test(el.value)?{field:'limit',value:el.value}:undefined
      if(!context||!['filter','compute'].includes(form.skill))return
      const value=el.value.trim()
      if(numeric.test(value)||(value.startsWith('$')&&columns.has(value.slice(1)))||
          (form.skill==='filter'&&states.has(value)))
        return {field:form.skill==='filter'?'threshold':'operand',value,...context}
      return
    }
    const address=practice&&view==='workspace'&&(el.dataset.cell||el.dataset.formulaCell)
    if(address&&coordinate.test(address)){
      const value=el.value.trim()
      if(value.length>64)return
      if(formula.test(value.toUpperCase()))return {field:'formula',value:value.toUpperCase(),cell:address}
      if(numeric.test(value)||code.test(value)||states.has(value))return {field:'cell',value,cell:address}
      return
    }
    if(/^(formula|cong thuc)$/.test(label)){
      const value=el.value.trim().toUpperCase()
      if(value.length<=64&&formula.test(value))return {field:'formula',value}
      return
    }
    if(practice&&/^(reference|ma tham chieu|invoice id|so hoa don|po number|don mua)$/.test(label))
      return code.test(el.value)?{field:'reference',value:el.value}:undefined
    let field
    if(/^(threshold|filter threshold|nguong|nguong loc|nguong so sanh|response time|thoi gian phan hoi)$/.test(label))field='threshold'
    else if(/^(quantity|so luong)$/.test(label))field='quantity'
    else if(/^(amount|so tien|invoice total vnd|tien hoa don dong)$/.test(label)||
      (practice&&el.id==='amount'&&el.type==='number'))field='amount'
    if(field&&numeric.test(el.value))return {field,value:el.value}
  }
  globalThis.atomsLiveFields=Object.freeze({blocked,detail})
})()
