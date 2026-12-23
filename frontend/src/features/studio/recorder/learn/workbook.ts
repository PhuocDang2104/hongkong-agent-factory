import { useRef, useState } from 'react'
import { request } from '../flow'
import { messageFor, type Catalog, type Guidance, type Localize, type Program, type Sheet, type Step } from './contracts'

export function shape(catalog:Catalog,program:Program,sheet:Sheet) {
  const columns=Object.keys(sheet.fields)
  const numbers=columns.filter(k=>sheet.fields[k]==='number')
  const links=catalog.paths.filter(p=>p.from===program.source && columns.includes(p.key)
    && !columns.some(k=>k.startsWith(p.to+'.')))
  const tools=['filter','sort','compute','group','join','take','unique','select'].filter(k=>
    catalog.skills[k] && (k!=='join'||links.length) && (k!=='compute'||numbers.length))
  return {columns,numbers,links,tools}
}

function initial(skill:string,fields:ReturnType<typeof shape>) {
  const {columns,numbers,links}=fields
  const numeric=numbers[0]??columns[0]
  switch(skill) {
    case 'filter': return [numeric,'','']
    case 'sort': return [numeric,'desc']
    case 'compute': return [numeric,'',numbers[1]?'$'+numbers[1]:'','result']
    case 'group': return [columns[0],'count','*','count']
    case 'join': return [links[0].key,links[0].to]
    case 'take': return ['3']
    case 'unique': return [columns[0]]
    default: return []
  }
}

export function guidance(t:Localize, action:Step, change:(i:number,v:string)=>void): Guidance|undefined {
  const [left,op,right]=action.args
  if(op||!right)return
  if(action.skill==='filter' && !right.startsWith('$') && Number.isFinite(Number(right))) {
    return {text:t('Nếu '+left+' đúng bằng '+right+', bạn có giữ dòng đó không? Chọn dấu so sánh để mình ghi đúng ngưỡng.',
      'Should a row with '+left+' exactly '+right+' be kept? Choose the comparison so I can record the boundary.'),
      answers:['>','>=','<','<=','='].map(label=>({label,apply:()=>change(1,label)}))}
  }
  if(action.skill==='compute') return {
    text:t('Bạn muốn tính gì từ hai giá trị này? Mình cần biết cả phép tính và thứ tự hai vế.',
      'Which calculation do you want? The operator and order of the two values affect the result.'),
    answers:['-','+','*','/'].map(label=>({label:left+' '+label+' '+right.replace(/^\$/,''),apply:()=>change(1,label)})),
  }
}

export function useWorkbook(catalog:Catalog,t:Localize,logging=false) {
  const preferred=new URLSearchParams(location.search).get('sheet')
  const first=preferred && Object.hasOwn(catalog.tables,preferred)?preferred:Object.keys(catalog.tables)[0]
  const [program,setProgram]=useState<Program>({source:first,steps:[]})
  const [sheet,setSheet]=useState<Sheet>(catalog.tables[first])
  const [action,setAction]=useState<Step>({skill:'',args:[]})
  const [times,stamp]=useState<number[]>([])
  const [busy,wait]=useState(false)
  const [error,fail]=useState('')
  const task=useRef<AbortController|undefined>(undefined)
  const fields=shape(catalog,program,sheet)

  function reset(source=program.source) {
    task.current?.abort()
    task.current=undefined
    setProgram({source,steps:[]})
    stamp([])
    setSheet(catalog.tables[source])
    setAction({skill:'',args:[]})
    wait(false);fail('')
  }
  function choose(skill:string) {
    setAction({skill,args:initial(skill,fields)})
    fail('')
  }
  function change(index:number,value:string) {
    const args=action.args.slice()
    args[index]=value
    if(action.skill==='filter' && index===0) {args[1]='';args[2]=''}
    if(action.skill==='group' && index===1) {
      args[2]=value==='count'?'*':fields.numbers[0]
      args[3]=value
    }
    if(action.skill==='join') args[1]=fields.links.find(link=>link.key===value)!.to
    setAction({...action,args});fail('')
  }
  function select(key:string) {
    const args=action.args.includes(key)?action.args.filter(k=>k!==key):[...action.args,key]
    setAction({...action,args})
  }
  async function preview(steps:Step[]) {
    if(task.current)return
    const controller=new AbortController()
    const next={source:program.source,steps}
    task.current=controller
    wait(true)
    try {
      const data=await request<Sheet>('learn/preview',next,controller.signal)
      if(controller.signal.aborted)return
      if(logging) {
        const at=Date.now()
        stamp(previous=>steps.length>previous.length?[...previous,at]:previous.slice(0,steps.length))
      }
      setProgram(next)
      setSheet(data)
      choose('')
    } catch (e) { if(!controller.signal.aborted) fail(messageFor(t,e)) }
    finally { if(task.current===controller) {task.current=undefined;wait(false)} }
  }
  const apply=()=>preview([...program.steps,action])
  const undo=()=>preview(program.steps.slice(0,-1))
  const valid=action.args.length>0 && action.args.every(v=>!!v.trim()) && program.steps.length<10
  return {sheet,program,times,action,fields,busy,error,valid,reset,choose,change,select,apply,undo,
    guide:guidance(t,action,change)}
}
export type Workbook=ReturnType<typeof useWorkbook>
