import {scoped} from '../../employee'
import {columns,rowCount,maxText,type Cells} from './formula'
import type {Source,App} from './model'
import {example,type Table} from './query'

export type Sheet='blank'|'ledger'
export type Chat={thread:string;text:string;at:number;id:string}
export type QueryView={table:Table;filter:string;sql:string;ran?:string;editor:boolean;order?:{name:string;direction:1|-1}}
export type Work={
  blank:Cells;ledger:Cells;sheet:Sheet;title:string;thread:string;sent:Chat[];drafts:Record<string,string>
  db:QueryView
}
export type Change=
  | {type:'cells';sheet:Sheet;values:Cells}
  | {type:'sheet';sheet:Sheet}
  | {type:'title';value:string}
  | {type:'thread';code:string}
  | {type:'message';message:Chat}
  | {type:'draft';code:string;value:string}
  | {type:'database';patch:Partial<QueryView>}

export const sampleSource:Source={revision:'local',source:'Workspace',orders:[
  {code:'PO-001',request:'PR-26-001',vendor:'SUP-01',amount:186000000,invoice:'HD-001',billed:186000000},
  {code:'PO-008',request:'PR-26-008',vendor:'SUP-02',amount:240000000,invoice:'HD-008',billed:240080000},
  {code:'PO-009',request:'PR-26-009',vendor:'SUP-05',amount:80000000,invoice:'HD-009',billed:80000000},
  {code:'PO-010',request:'PR-26-010',vendor:'SUP-01',amount:56000000,invoice:'HD-010',billed:56000000},
  {code:'PO-011',request:'PR-26-011',vendor:'SUP-01',amount:200000000,invoice:'HD-001',billed:200000000},
  {code:'PO-014',request:'PR-26-014',vendor:'SUP-06',amount:100000000,invoice:'HD-014',billed:100000000}
]}
export const blankWork=():Work=>({
  blank:{},ledger:{},sheet:'blank',title:'',thread:'',sent:[],drafts:{},
  db:{table:'orders',filter:'',sql:example,editor:false}
})
export const cellKey=(name:string)=>/^[A-P][1-9]\d{0,2}$/.test(name)&&+name.slice(1)<=rowCount
export function emptyRow(cells:Cells,start=2){
  for(let i=start;i<=rowCount;i++)if(![...columns.slice(0,6)].some(c=>cells[c+i]))return i
  return rowCount+1
}
export function applyChange(w:Work,c:Change):Work{
  switch(c.type){
    case 'cells':{
      if(c.sheet!=='ledger'&&c.sheet!=='blank')return w
      const cells={...w[c.sheet]}
      for(const [key,value] of Object.entries(c.values)){
        if(!cellKey(key)||typeof value!=='string'||value.length>maxText)return w
        if(value||key.slice(1)==='1'&&c.sheet==='ledger')cells[key]=value
        else delete cells[key]
      }
      return {...w,[c.sheet]:cells}
    }
    case 'sheet':return {...w,sheet:c.sheet}
    case 'title':return {...w,title:c.value.slice(0,64)}
    case 'thread':return {...w,thread:c.code}
    case 'draft':return {...w,drafts:{...w.drafts,[c.code]:c.value.slice(0,1000)}}
    case 'message':{
      const m=c.message
      if(!m.text.trim()||m.text.length>1000||w.sent.some(item=>item.id===m.id))return w
      return {...w,sent:[...w.sent.slice(-199),m],drafts:{...w.drafts,[m.thread]:''}}
    }
    case 'database':return {...w,db:{...w.db,...c.patch}}
    default:return w
  }
}

// Only the owner stores work. Guide steps, provider state and graph receipts are never
// restored as trusted inputs. Other tabs always join the live room.
const workKey=(scratch:boolean)=>scoped(scratch?'atoms.workspace.practice.v1':'atoms.workspace.free.v1')
export function remember(work:Work,app:App,scratch=false){
  try{sessionStorage.setItem(workKey(scratch),JSON.stringify({work,app}));return true}catch{return false}
}
export function restore(scratch=false):{work:Work;app:App}|undefined{
  try{
    const data=JSON.parse(sessionStorage.getItem(workKey(scratch))??'null')
    const w=data?.work
    if(!w||!['messages','sheets','database'].includes(data.app)||!['blank','ledger'].includes(w.sheet)||
      !w.db||!['orders','invoices'].includes(w.db.table)||!w.drafts||!Array.isArray(w.sent))return
    if(![w.blank,w.ledger].every(cells=>cells&&Object.entries(cells).every(([id,v])=>
      cellKey(id)&&typeof v==='string'&&v.length<=maxText)))return
    return data
  }catch{return}
}
