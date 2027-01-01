import {nameOf,describe,filterText,numericOperands,type Step,type Localize,type Program} from '../recorder/learn/contracts'
import {column,type Agent,type Source} from './agents'

export function explain(step:Step,t:Localize,invoice=false) {
  const [key,op,rhs,out]=step.args
  const label=(key:string)=>invoice&&key==='code'?'PO':invoice&&key==='amount'?t('Giá trị PO','PO amount'):column(key,t)
  const format=(s:string)=>/^-?\d{4,}$/.test(s)&&Number.isSafeInteger(Number(s))?
    new Intl.NumberFormat(t('vi-VN','en-US')).format(Number(s)):s
  switch(step.skill){
    case 'read':return nameOf(t,key)
    case 'filter':return filterText(step.args,t,label,format)
    case 'compute':return label(out)+' = '+label(key)+' '+op+' '+(rhs?.startsWith('$')?label(rhs.slice(1)):format(rhs))
    case 'select':return step.args.map(label).join(', ')
    case 'join':return label(key)+' → '+nameOf(t,op)
    case 'sort':return label(key)+(op==='asc'?t(' tăng dần',' ascending'):t(' giảm dần',' descending'))
    case 'take':return key+t(' dòng đầu',' first rows')
    case 'group':{
      const aggregation:Record<string,string>={sum:t('Tổng','Sum'),avg:t('Trung bình','Average'),count:t('Đếm','Count'),
        min:t('Nhỏ nhất','Minimum'),max:t('Lớn nhất','Maximum')}
      return label(key)+' · '+(aggregation[op]??op)+' '+(rhs==='*'?t('số dòng','rows'):label(rhs))
    }
    case 'unique':return label(key)
    default:return describe(step,t)
  }
}

export type Control={index:number;field:number;choices?:[string,string][];mode:'sign'|'limit'|'sort'|'number'}
export function controls(agent:Agent,t:Localize){
  const items:Control[]=[]
  agent.spec.program.steps.forEach(({skill,args},index)=>{
    if(skill==='compute'&&agent.recipe){
      items.push({index,field:0,mode:'sign',choices:[
        ['billed',t('Hóa đơn − Giá trị PO','Invoice total − PO amount')],
        ['amount',t('Giá trị PO − Hóa đơn','PO amount − Invoice total')]]})
    }
    if(skill==='take')items.push({index,field:0,mode:'limit'})
    if(skill==='sort')items.push({index,field:1,mode:'sort',choices:[['asc',t('Tăng dần','Ascending')],['desc',t('Giảm dần','Descending')]]})
    for(const field of numericOperands({skill,args}))items.push({index,field,mode:'number'})
  })
  return items
}

export function change(program:Program,control:Control,value:string):Program {
  const {index,field,mode}=control
  const steps=program.steps.map((step,i)=>{
    if(i!==index)return step
    const args=[...step.args]
    args[field]=value
    if(mode==='sign')args[2]=value==='amount'?'$billed':'$amount'
    return {...step,args}
  })
  return {source:program.source,steps}
}
export const variant=(agent:Agent,program:Program):Source=>({kind:'variant',id:agent.id,digest:agent.spec.digest,program})
