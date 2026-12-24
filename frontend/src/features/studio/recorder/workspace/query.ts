import type {Order} from './model'
import type {Step} from '../learn/contracts'

export type RecordRow=Record<string,string|number>
export const tables={
  orders:['code','request','invoice','vendor','amount','billed'],
  invoices:['invoice','code','vendor','billed','amount','delta']
}
export type Table=keyof typeof tables
export type QueryResult={columns:string[];rows:RecordRow[];table:Table}
export const example="SELECT code, invoice, amount FROM orders\nWHERE amount >= 80000000 ORDER BY amount DESC LIMIT 5"
export const people:Record<string,[string,string,string]>={
  'SUP-01':['Khánh Linh','Lam Sơn','KL'],'SUP-02':['Hoàng Minh','Minh Hà','HM'],
  'SUP-05':['Thảo Vy','An Phát','TV'],'SUP-06':['Quốc Bảo','Đại Nam','QB']
}
export function records(orders:Order[],table:Table):RecordRow[]{
  return orders.map(item=>{
    const row:RecordRow={...item,vendor:people[item.vendor]?.[1]??item.vendor}
    if(table==='invoices')row.delta=item.billed-item.amount
    return Object.fromEntries(tables[table].map(k=>[k,row[k]]))
  })
}
type Projection={field:string;aggregate?:string;alias:string}
export const compare=(a:string|number,b:string|number)=>typeof a==='number'&&typeof b==='number'?a-b:
  String(a).localeCompare(String(b),'vi',{sensitivity:'accent',numeric:true})
function like(text:string,pattern:string){
  // SQL wildcards without interpolating user strings into regular expressions.
  let states=[true,...Array(text.length).fill(false)]
  for(const part of pattern.toLowerCase()){
    const before=states
    states=[part==='%'&&before[0]]
    for(let i=0;i<text.length;i++)
      states.push(part==='%'?before[i+1]||states[i]:before[i]&&(part==='_'||part===text[i].toLowerCase()))
  }
  return states[text.length]
}

// Only a SELECT grammar over two in-memory relations. No connection, mutation or SQL forwarding.
export function query(input:string,orders:Order[],observe?:(steps:Step[])=>void):QueryResult{
  const steps:Step[]=[]
  let supported=true
  if(input.length>2048)throw Error('size')
  const tokens=input.match(/'(?:[^']|'')*'|[a-zA-Z_]\w*|-?\d+(?:\.\d+)?|<>|!=|<=|>=|\S/g)??[]
  let index=0
  const peek=()=>tokens[index]?.toLowerCase()
  const take=(word:string)=>peek()===word&&!!tokens[index++]
  function need(word:string){if(!take(word))throw Error('syntax')}
  function ident(){
    const name=peek()
    if(!name||!/^[a-z_]\w*$/.test(name))throw Error('syntax')
    index++
    return name
  }
  if(!take('select'))throw Error('readonly')
  const projection:Projection[]=[]
  if(!take('*')){
    do{
      let field=ident(),aggregate:string|undefined
      if(take('(')){
        aggregate=field
        if(!['min','max','avg','count','sum'].includes(aggregate))throw Error('syntax')
        field=take('*')?'*':ident()
        need(')')
      }
      const alias=take('as')?ident():aggregate?aggregate+'('+field+')':field
      if(projection.some(p=>p.alias===alias))throw Error('duplicate')
      projection.push({field,aggregate,alias})
    }while(take(','))
  }
  need('from')
  if(take('public'))need('.')
  const table=ident()
  if(table!=='orders'&&table!=='invoices')throw Error('table')
  const columns=tables[table]
  if(table==='invoices')steps.push({skill:'compute',args:['billed','-','$amount','delta']})
  function check(name:string){
    if(!columns.includes(name))throw Error('column')
    return name
  }
  let rows=records(orders,table)
  if(take('where')){
    do{
      const key=check(ident())
      const op=peek()
      index++
      if(!['=','!=','<>','<','>','>=','<=','like'].includes(op))throw Error('syntax')
      const raw=tokens[index++]??''
      const value=/^'(?:[^']|'')*'$/.test(raw)?raw.slice(1,-1).replaceAll("''","'"):Number(raw)
      if(!raw||typeof value==='number'&&!Number.isFinite(value))throw Error('value')
      // Record typed comparisons only. Text must be an exact identifier from this synthetic table.
      const numeric=['amount','billed','delta'].includes(key)
      const known=orders.some(row=>row[key as keyof Order]===value)
      if(op==='like'||op==='<>'||key==='vendor'||(numeric?typeof value!=='number':!known))supported=false
      else steps.push({skill:'filter',args:[key,op,String(value)]})
      rows=rows.filter(row=>{
        const result=compare(row[key],value)
        switch(op){
          case '=':return result===0
          case '<>':case '!=':return result!==0
          case '<':return result<0
          case '>':return result>0
          case '<=':return result<=0
          case '>=':return result>=0
          case 'like':return like(String(row[key]),String(value))
        }
      })
    }while(take('and'))
  }
  if(take('order')){
    need('by')
    const key=ident()
    const name=check(projection.find(p=>p.alias===key)?.field??key)
    const desc=take('desc')
    if(!desc)take('asc')
    if(name==='vendor')supported=false
    steps.push({skill:'sort',args:[name,desc?'desc':'asc']})
    rows.sort((a,b)=>(desc?-1:1)*compare(a[name],b[name]))
  }
  let limit=rows.length+1
  if(take('limit')){
    const token=tokens[index++]??''
    if(!/^\d{1,6}$/.test(token))throw Error('limit')
    limit=Number(token)
    if(limit<1||limit>500)supported=false
    steps.push({skill:'take',args:[String(limit)]})
  }
  take(';')
  if(index!==tokens.length)throw Error('syntax')
  for(const p of projection)if(p.field!=='*'||p.aggregate!=='count')check(p.field)
  if(projection.some(p=>p.aggregate)){
    const result=projection.map(({alias,aggregate,field})=>{
      if(!aggregate)throw Error('syntax')
      if(aggregate==='count')return [alias,rows.length]
      if(!['amount','billed','delta'].includes(field))throw Error('numeric')
      const values=rows.map(row=>Number(row[field]))
      if(!values.length)return [alias,'NULL']
      const sum=values.reduce((a,b)=>a+b,0)
      return [alias,aggregate==='avg'?sum/values.length:aggregate==='min'?Math.min(...values):aggregate==='max'?Math.max(...values):sum]
    })
    rows=[Object.fromEntries(result)]
  }else if(projection.length){
    rows=rows.map(row=>Object.fromEntries(projection.map(p=>[p.alias,row[p.field]])))
  }
  if(supported&&!projection.some(p=>p.aggregate||p.field!==p.alias))observe?.(steps)
  return {table,columns:projection.length?projection.map(p=>p.alias):columns,rows:rows.slice(0,limit)}
}
