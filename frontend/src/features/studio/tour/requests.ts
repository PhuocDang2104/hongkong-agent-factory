import type { SheetOutput } from '../assistant/tableProject'

// All local tour surfaces use the same synthetic conversation, in arrival order.
export const requests = [
  {message:'2 laptops',item:'Laptop',quantity:2},
  {message:'5 mice',item:'Mouse',quantity:5},
  {message:'3 monitors',item:'Monitor',quantity:3},
  {message:'8 cables',item:'Cable',quantity:8},
] as const
export const chatId = 'chat-to-excel'
export const chatName = 'Log requests in Excel'
export const chatPrompt = 'Create an agent that logs each Teams request in Excel with the item and quantity.'
export const chatInput = requests.map(row=>row.message).join('\n')
export const chatOutput = '@tour-request-sheet'
export const chatFields = '@tour-fields'

// A small, deterministic example. No chat, spreadsheet or model connection.
export function splitRequest(message:string) {
  const parts=/^(\d+)\s+(.+)$/u.exec(message.trim())
  if(!parts || !Number.isSafeInteger(+parts[1]) || +parts[1]<1 || parts[2].includes('|'))
    throw Error('Use one request per line, for example “2 laptops”.')
  const label=parts[2].trim()
  const known=requests.find(r=>r.message.split(' ')[1]===label.toLowerCase())
  const item=known?.item ?? label.charAt(0).toUpperCase()+label.slice(1)
  return item+' | '+parts[1]
}

export function requestSheet(lines:string[],messages?:string[]): SheetOutput & {messages?:string[]} {
  const sheet:SheetOutput={columns:['Item','Quantity'],rows:[],exceptions:[]}
  for(const line of lines){
    const [Item,quantity,...extra]=line.split('|').map(cell=>cell.trim())
    if(!Item || !/^\d+$/.test(quantity) || !Number.isSafeInteger(+quantity) || extra.length)
      throw Error('Each row needs an item and a quantity.')
    sheet.rows.push({Item,Quantity:+quantity})
  }
  return messages?.length===lines.length ? {...sheet,messages} : sheet
}
