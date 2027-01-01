import type { Graph } from './pipeline'
import type { SheetOutput } from './assistant/tableProject'

const operators = {
  '=': (a:number,b:number) => a === b,
  '!=': (a:number,b:number) => a !== b,
  '<': (a:number,b:number) => a < b,
  '<=': (a:number,b:number) => a <= b,
  '>': (a:number,b:number) => a > b,
  '>=': (a:number,b:number) => a >= b,
}

export type Register = {
  fields: {name:string;type:'text'|'number'}[]
  rules: {id:string;left:string;op:keyof typeof operators;right:string}[]
  scope: 'all'|'where'
  predicate: string
  outputs: string[]
}

export function registerOf(graph?:Graph) {
  return graph?.nodes.find(node=>node.data.skill==='operation')?.data.register
}

function numeric(value:string) {
  const n=Number(value)
  if (!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) ||
      !Number.isFinite(n) || Math.abs(n)>Number.MAX_SAFE_INTEGER)
    throw Error('Invalid register number.')
  return n
}

// The only wire adapter for raw manual entries. The final, hidden cell travels with
// each record on edit or reorder. No business field is a substitute for row identity.
export function registerLines(rows:unknown) {
  if (!Array.isArray(rows) || rows.length>500) throw Error('A register run accepts up to 500 entries.')
  return rows.map(row=>JSON.stringify(row))
}

export function runRegister(program:Register, lines:string[]):SheetOutput {
  const {fields, rules, outputs:columns, scope, predicate}=program
  const flags=new Set(rules.map(r=>r.id))
  const names=[...fields.map(f=>f.name),...rules.map(r=>r.id)]
  if (lines.length>500 || !fields.length || !rules.length || columns.length>14 ||
      new Set(names).size!==names.length || new Set(columns).size!==columns.length ||
      names.some(n=>!n.trim() || ['_rowId','__proto__','prototype','constructor'].includes(n)) ||
      columns.some(k=>!names.includes(k)) || fields.some(f=>!columns.includes(f.name)) ||
      (scope==='all' ? !!predicate : scope!=='where' || !flags.has(predicate)))
    throw Error('Invalid register schema.')
  const required=new Set(rules.map(r=>r.left))
  const comparisons=rules.map(rule=>{
    if (!Object.hasOwn(operators,rule.op) || !fields.some(f=>f.name===rule.left && f.type==='number'))
      throw Error('Invalid numeric comparison.')
    return {...rule, compare:operators[rule.op], threshold:numeric(rule.right)}
  })
  const result:SheetOutput={columns:[...columns],rows:[],exceptions:[]}
  const seen=new Set<string>()
  for (const line of lines) {
    const cells:unknown=JSON.parse(line)
    if (!Array.isArray(cells) || cells.length!==fields.length+1 ||
        cells.some(c=>typeof c!=='string' || c.length>512))
      throw Error('The register entry does not match this version.')
    const id=cells[fields.length]
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(id) || seen.has(id))
      throw Error('Missing or repeated register row ID.')
    seen.add(id)
    const row:Record<string,string|number>={_rowId:id}
    const missing:string[]=[]
    fields.forEach(({name,type},i)=>{
      const value=cells[i].trim()
      row[name]=type==='number' && value ? numeric(value) : value
      if (!value && required.has(name)) missing.push(name)
    })
    if (missing.length) {
      result.exceptions.push({row,missing})
      continue
    }
    for (const rule of comparisons)
      row[rule.id]=Number(rule.compare(Number(row[rule.left]),rule.threshold))
    if (scope==='all' || row[predicate]===1)
      result.rows.push(Object.fromEntries(['_rowId',...columns].map(k=>[k,row[k]])))
  }
  return result
}

export function registerCsv(sheet:SheetOutput) {
  function cell(value:unknown) {
    const text=String(value??'')
    const prefix=typeof value==='string' && /^\s*[=+\-@\t\r]/.test(text) ? "'" : ''
    return '"'+prefix+text.replaceAll('"','""')+'"'
  }
  return '\ufeff'+[sheet.columns,...sheet.rows.map(r=>sheet.columns.map(k=>r[k]))]
    .map(row=>row.map(cell).join(',')).join('\r\n')
}
