// A small spreadsheet interpreter. No script evaluation, external data or recursive
// expansion of arbitrary ranges. Each recalculation reads a single sheet snapshot.
export type Cells=Record<string,string>
export const columns='ABCDEFGHIJKLMNOP'
export const rowCount=100
export const maxText=512
export function address(cell:string){
  if(!/^[A-P][1-9]\d{0,2}$/.test(cell)||Number(cell.slice(1))>rowCount)throw Error('#REF!')
  return [columns.indexOf(cell[0]),Number(cell.slice(1))]
}
export function pasteBlock(cell:string,text:string):Cells{
  const [col,row]=address(cell)
  const data:Cells={}
  if(text.length>256000)throw Error('#SIZE!')
  const lines=text.replace(/\r\n?/g,'\n').replace(/\n$/,'').split('\n')
  for(const [i,line] of lines.entries()){
    for(const [j,value] of line.split('\t').entries()){
      if(row+i>rowCount||col+j>=columns.length||value.length>maxText)throw Error('#SIZE!')
      data[columns[col+j]+(row+i)]=value
    }
  }
  return data
}
function literal(v:string){
  const text=v.trim()
  if(/^[+-]?\d{1,3}(?:\.\d{3}){2,}$/.test(text))return Number(text.replaceAll('.',''))
  if(/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(text))return Number(text)
  if(/^[+-]?\d+,\d+$/.test(text))return Number(text.replace(',','.'))
  return v
}
function numeric(n:string|number){
  if(n==='')return 0
  if(typeof n!=='number')throw Error('#VALUE!')
  if(!Number.isFinite(n))throw Error('#NUM!')
  return n
}
function parse(expr:string,get:(key:string)=>number|string){
  if(expr.length>maxText)throw Error('#SIZE!')
  const tokens=expr.toUpperCase().match(/\$?[A-Z]+\$?\d+|[A-Z]+|\d+\.?\d*|\.\d+|[^\s]/g)??[]
  let i=0,depth=0,span=0
  const accept=(ch:string)=>tokens[i]===ch&&!!tokens[i++]
  function need(ch:string){if(!accept(ch))throw Error('#ERROR!')}
  const id=(t:string)=>t?.replaceAll('$','')
  function call(name:string){
    need('(')
    const args:number[]=[]
    do{
      if(tokens[i+1]===':'){
        const [a,r]=address(id(tokens[i++]))
        need(':')
        const [b,s]=address(id(tokens[i++]))
        for(let row=Math.min(r,s);row<=Math.max(r,s);row++){
          for(let col=Math.min(a,b);col<=Math.max(a,b);col++){
            if(++span>3200)throw Error('#SIZE!')
            const val=get(columns[col]+row)
            if(typeof val==='number')args.push(val)
          }
        }
      }else args.push(expression())
    }while(accept(',')||accept(';'))
    need(')')
    const sum=args.reduce((a,b)=>a+b,0)
    switch(name){
      case 'SUM':return sum
      case 'AVERAGE':if(!args.length)throw Error('#DIV/0!');return sum/args.length
      case 'COUNT':return args.length
      case 'MIN':return args.length?Math.min(...args):0
      case 'MAX':return args.length?Math.max(...args):0
      case 'ABS':if(args.length!==1)throw Error('#VALUE!');return Math.abs(args[0])
      case 'ROUND':{
        const digits=args[1]??0
        if(!args.length||args.length>2||!Number.isInteger(digits)||Math.abs(digits)>12)throw Error('#VALUE!')
        const scale=10**digits
        return Math.sign(args[0])*Math.round(Math.abs(args[0])*scale)/scale
      }
      default:throw Error('#NAME?')
    }
  }
  function expression(min=0):number{
    if(++depth>48)throw Error('#SIZE!')
    const token=tokens[i++]
    let x:number
    if(token==='('){x=expression();need(')')}
    else if(token==='-'||token==='+')x=(token==='-'?-1:1)*expression(3)
    else if(/^[A-Z]+$/.test(token??''))x=call(token)
    else if(/^\$?[A-Z]+\$?\d+$/.test(token??''))x=numeric(get(id(token)))
    else if(/^[\d.]/.test(token??''))x=Number(token)
    else throw Error('#ERROR!')
    while(i<tokens.length){
      if(accept('%')){x/=100;continue}
      const op=tokens[i]
      const power=op==='+'||op==='-'?1:op==='*'||op==='/'?2:op==='^'?3:-1
      if(power<min)break
      i++
      const y=expression(power+(op==='^'?0:1))
      if(op==='/'&&y===0)throw Error('#DIV/0!')
      x=op==='+'?x+y:op==='-'?x-y:op==='*'?x*y:op==='/'?x/y:x**y
    }
    depth--
    return numeric(x)
  }
  const result=expression()
  if(i!==tokens.length)throw Error('#ERROR!')
  return Number(result.toPrecision(15))
}

export function calculate(cells:Cells){
  const cache=new Map<string,number|string>()
  const errors=new Map<string,Error>()
  const visiting=new Set<string>()
  function get(key:string):number|string{
    address(key)
    if(cache.has(key))return cache.get(key)!
    if(errors.has(key))throw errors.get(key)
    if(visiting.has(key))throw Error('#CYCLE!')
    if(visiting.size>=128)throw Error('#SIZE!')
    visiting.add(key)
    try{
      const raw=cells[key]??''
      const value=raw.startsWith('=')?parse(raw.slice(1),get):raw.startsWith("'")?raw.slice(1):literal(raw)
      if(typeof value==='number')numeric(value)
      cache.set(key,value)
      return value
    }catch(error){
      const fault=error instanceof Error&&error.message.startsWith('#')?error:Error('#ERROR!')
      errors.set(key,fault)
      throw fault
    }finally{visiting.delete(key)}
  }
  return (key:string)=>{
    try{return get(key)}catch(error){return (error as Error).message}
  }
}
