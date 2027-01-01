/* global document, localStorage, confirm, URL, Blob, setTimeout, crypto */
'use strict'
const $=id=>document.getElementById(id)
const data=JSON.parse($('definition').textContent)
const {spec,revision,store,accent}=data
const {fields,layout,formula}=spec
const typed=$('editor').dataset.register==='typed'
document.documentElement.style.setProperty('--brand',accent)
document.title=document.querySelector('h1').textContent=spec.title
$('version').textContent='v'+revision+' · '+layout
const el=(name,parent,text,cls)=>{
  const n=document.createElement(name)
  if(text!==undefined)n.textContent=text
  if(cls)n.className=cls
  parent.append(n)
  return n
}
const statusIndex=fields.findIndex(f=>f.type==='status')
const states=['Open','In progress','Done']
const nums=fields.flatMap((f,i)=>f.type==='number'?[i]:[])
const calc=layout==='Calculator'
const labels=fields.map(f=>f.name).concat(calc?[formula]:[])
const options=(node,list)=>list.forEach(item=>el('option',node,item))
const inputs=fields.map((f,i)=>{
  const label=el('label',$('fields'),f.name)
  const choices=f.type==='status'?states:f.type==='priority'?['Normal','High','Low']:null
  const input=el(choices?'select':f.type==='note'?'textarea':'input',label)
  if(choices)options(input,choices)
  else if(input.tagName==='INPUT')input.type=f.type
  if(f.type==='number')input.step='any'
  else input.maxLength=500
  input.required=typed?!!f.required:i===0||(calc&&f.type==='number')
  return input
})
$('filter').hidden=statusIndex<0||!spec.search
$('search').hidden=!spec.search
$('csv').hidden=!spec.csv
$('stats').hidden=!spec.summary
options($('filter'),['All statuses',...states])
let records=[],editing=null
const shared=$('editor').studioRecords
function temporary(){ $('memory').textContent='Temporary storage · keep a CSV copy' }
if(shared){
 records=shared.read()
 shared.subscribe(next=>{
  const inEdit=editing!==null
  records=next
  if(inEdit)clear()
  render()
  $('feedback').textContent=inEdit?'Entries changed. Select a row to edit again.':'Entries refreshed'
 })
}else try{
 const saved=JSON.parse(localStorage.getItem(store)||'[]')
 if(Array.isArray(saved))records=saved.filter(row=>Array.isArray(row)&&row.length===labels.length+Number(typed)&&row.every(x=>typeof x==='string'))
}catch{temporary()}
async function persist(message){
 if(shared){
  const ok=await shared.save(records)
  $('feedback').textContent=ok?message:'Save not confirmed. Check sync status.'
  return
 }
 try{localStorage.setItem(store,JSON.stringify(records));$('feedback').textContent=message}catch{temporary()}
}
function calculate(values){
 const a=nums.map(i=>Number(values[i]))
 const sum=a.reduce((x,y)=>x+y,0)
 const n=formula==='Sum'?sum:formula==='Average'?sum/a.length:formula==='Product'?a.reduce((x,y)=>x*y,1):formula==='Difference'?a.reduce((x,y)=>x-y):a[0]/a[1]*100
 return Number.isFinite(n)?String(Number(n.toFixed(6))):''
}
function updateResult(){
 if(!calc)return
 $('result').hidden=false
 $('result').textContent=formula+' · '+(calculate(inputs.map(input=>input.value))||'Check input')
}
$('editor').oninput=updateResult
function clear(){
 $('editor').reset()
 $('heading').textContent='New entry'
 $('feedback').textContent=''
 editing=null
 updateResult()
}
$('clear-entry').onclick=clear
$('editor').onsubmit=e=>{
 e.preventDefault()
 const row=inputs.map(i=>i.value.trim())
 if(typed){
  if(!row.some(Boolean)){inputs[0].focus();$('feedback').textContent='Enter at least one value.';return}
  if(editing===null&&records.length>=500){$('feedback').textContent='A register run accepts up to 500 entries.';return}
  row.push(editing===null?crypto.randomUUID():records[editing][fields.length])
 }else if(!row[0]){inputs[0].focus();$('feedback').textContent='Complete the first field.';return}
 if(calc){
  const result=calculate(row)
  if(!result){$('feedback').textContent='Check the numbers and the divisor.';return}
  row.push(result)
 }
 if(editing===null)records.unshift(row)
 else records[editing]=row
 clear();persist('Entry saved');render()
}
function actions(parent,row){
 el('button',parent,'Edit').onclick=()=>{
   editing=records.indexOf(row)
   inputs.forEach((input,i)=>input.value=row[i])
   $('heading').textContent='Edit entry'
   $('feedback').textContent=''
   updateResult()
   inputs[0].focus()
 }
 el('button',parent,'Delete','remove').onclick=()=>{
   if(!confirm('Delete this entry?'))return
   records.splice(records.indexOf(row),1);clear();persist('Entry deleted');render()
 }
}
function visible(){
 const key=$('search').value.toLowerCase().trim()
 return records.filter(r=>(!$('filter').selectedIndex||r[statusIndex]===$('filter').value)&&r.slice(0,labels.length).some(v=>v.toLowerCase().includes(key)))
}
function render(){
 const rows=visible()
 $('count').textContent=rows.length+(rows.length===1?' entry':' entries')
 $('empty').hidden=!!rows.length
 $('empty').textContent=records.length?'No matches. Change your filters.':'Save an entry to get started.'
 $('stats').replaceChildren()
 function stat(name,value){const box=el('div',$('stats'),undefined,'stat');el('small',box,name);el('b',box,value)}
 stat('Visible entries',rows.length)
 if(statusIndex>=0)stat('Completed',rows.filter(r=>r[statusIndex]==='Done').length)
 const list=calc?[fields.length]:nums.slice(0,3)
 list.forEach(i=>stat('Total · '+labels[i],rows.reduce((sum,r)=>sum+Number(r[i]||0),0).toLocaleString('en-US',{maximumFractionDigits:6})))
 $('rows').replaceChildren()
 if(layout==='Board'){
   const board=el('div',$('rows'),undefined,'board')
   states.forEach(status=>{
     const lane=el('div',board,undefined,'lane')
     el('b',lane,status)
     rows.filter(r=>r[statusIndex]===status).forEach(r=>{
       const card=el('div',lane,undefined,'card')
       el('strong',card,r[0])
       fields.forEach((f,i)=>{if(i&&i!==statusIndex&&r[i])el('small',card,f.name+' · '+r[i])})
       actions(card,r)
     })
   })
 }else{
   const table=el('table',$('rows'))
   const head=el('tr',el('thead',table))
   labels.concat('Actions').forEach(v=>el('th',head,v))
   const body=el('tbody',table)
   rows.forEach(row=>{
     const tr=el('tr',body)
     row.slice(0,labels.length).forEach(v=>el('td',tr,v||'—'))
     actions(el('td',tr),row)
   })
 }
}
$('csv').onclick=()=>{
 const quote=x=>'"'+(/^\s*[=+\-@\t\r]/.test(x)?"'":'')+x.replace(/"/g,'""')+'"'
 const table=[labels,...visible()].map(row=>row.slice(0,labels.length).map(quote).join(',')).join('\r\n')
 const url=URL.createObjectURL(new Blob(['\ufeff',table],{type:'text/csv;charset=utf-8'}))
 const link=document.createElement('a')
 link.href=url;link.download='entries.csv';link.click()
 setTimeout(()=>URL.revokeObjectURL(url),5000)
}
$('filter').onchange=render
$('search').oninput=render
updateResult();render()
