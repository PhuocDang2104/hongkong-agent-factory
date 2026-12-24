import type {Program,Step} from '../learn/contracts'
import type {Order,State} from './model'
import type {QueryView} from './work'
import {columns,type Cells} from './formula'
import {compare,query,type QueryResult} from './query'

export type TableExample=QueryResult&{steps:Step[]}
export type Teaching={active:boolean;table?:TableExample;transferred?:boolean;unsupported?:boolean;changed?:boolean}

// Only allowlisted identifiers and numeric criteria are recorded. The original SQL stays in the app.
export function businessTable(db:QueryView,orders:Order[]):TableExample|undefined{
  try{
    let steps:Step[]|undefined
    if(db.filter||(db.editor&&db.sql.trim()&&db.sql!==db.ran))return
    const result=query(db.ran??'SELECT * FROM '+db.table,orders,ops=>{steps=ops})
    if(!steps||!result.rows.length)return
    if(db.order){
      const {name,direction}=db.order
      if(name==='vendor'||!result.columns.includes(name)||![1,-1].includes(direction))return
      steps.push({skill:'sort',args:[name,direction===1?'asc':'desc']})
      result.rows.sort((left,right)=>direction*compare(left[name],right[name]))
    }
    if(steps.length<=9)return {...result,steps}
  }catch{ /* Invalid queries remain editable, but do not become automation. */ }
}

export function exportCells(table:TableExample):Cells{
  const values:Cells={}
  table.columns.forEach((field,i)=>{
    values[columns[i]+'1']=field
    table.rows.forEach((row,r)=>{values[columns[i]+(2+r)]=String(row[field])})
  })
  return values
}

export function programForTable(s:State):Program|undefined{
  const capture=s.teaching,table=capture?.table
  if(!capture?.active||!table||capture.unsupported)return
  const steps=table.steps.slice()
  const fields=table.columns.slice()
  if(capture.transferred){
    const expected=exportCells(table)
    const cells=s.work.blank
    if(Object.entries(expected).some(([k,v])=>cells[k]!==v))return
    // Recognize one neighbouring row formula and generalize its field references.
    const extra=Object.keys(cells).filter(key=>!(key in expected))
    if(extra.length){
      const resultColumn=columns[fields.length]
      let rule:string[]|undefined
      for(const key of extra){
        const row=Number(key.slice(1))
        if(key[0]!==resultColumn||row<=1||row>table.rows.length+1)return
        const match=/^=([A-P])([0-9]+)([+\-*/])([A-P])([0-9]+)$/.exec(cells[key].replaceAll(' ','').toUpperCase())
        if(!match||Number(match[2])!==row||Number(match[5])!==row)return
        const left=fields[columns.indexOf(match[1])],right=fields[columns.indexOf(match[4])]
        if(typeof table.rows[0][left]!=='number'||typeof table.rows[0][right]!=='number')return
        const args=[left,match[3],'$'+right,'result']
        if(rule&&JSON.stringify(rule)!==JSON.stringify(args))return
        rule=args
      }
      if(rule){steps.push({skill:'compute',args:rule});fields.push('result')}
    }
  }else if(capture.changed)return
  steps.push({skill:'select',args:fields})
  return steps.length<=10?{source:'orders',steps}:undefined
}
