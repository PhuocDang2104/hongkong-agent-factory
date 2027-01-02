// Early protection for local UI and storage. The server independently inspects
// fields and binds aliases to a run. Never attempt to resolve an alias here.
const hkid=/(?<![A-Za-z0-9])[A-Za-z]{1,2}[ \t-]?[0-9]{6}[ \t]*[(（][ \t]*[0-9Aa][ \t]*[)）]/g
const compact=String.raw`[a-z]{1,2}[ \t-]?[0-9]{6}[ \t-]?[0-9a](?![a-z0-9])`
const labelled=new RegExp(String.raw`((?<![a-z])(?:HK[ \t]*ID|Hong Kong (?:ID|Identity Card)|(?:香港)?身[份分][證证])`+
  String.raw`(?:(?:[ \t]*(?:No\.?|Number|號碼?|号码?|is|là|是|為|为))?(?:[ \t]*[：:#=])?|(?=[ \t(（])[^\r\n0-9,;|：:#/，；\[\]]{1,64}[：:#])[ \t]*)`+compact,'gi')
const standalone=new RegExp(String.raw`^([ \t]*)`+compact+String.raw`(?=[ \t]*\r?$)`,'gim')

const privateFields=/((?:\b(?:full[ _-]?name|customer[ _-]?name|home[ _-]?address|address|passport|account[ _-]?(?:no|number)|cccd|cmnd)|họ (?:và )?tên|tên khách hàng|địa chỉ|số tài khoản|姓名|住址|地址|戶口號碼)[ \t]*[:：=][ \t]*)(?![ \t]|\[)[^\n,;|\t]+/giu
const personalName=/(?<![\p{L}\d])((?:my name is|tôi (?:tên là|là)|contact person|account holder|người nhận|full name|họ (?:và )?tên|tên khách hàng|ông|bà|anh|chị|mr\.?|mrs\.?|ms\.?)[ \t]+)([\p{L}'’-]+(?:[ \t]+[\p{L}'’-]+){1,5})/giu
const hanName=/((?:我叫|收件人|客[戶户]姓名|姓名|我的名字是)[ \t]*[：:=]?[ \t]*)\p{Script=Han}{2,6}(?=[\s，。；,;]|$)/gu
const credential=/((?:password|passwd|mật khẩu|secret|api[_ -]?key|token|authorization|cookie|otp|密碼|验证码|驗證碼)[ \t]*[:：=][ \t]*)(?:bearer[ \t]+)?[^\s&,;]+/gi
const amount=/(?:\b(?:amount|total|price|budget|cost|balance|vnd|hkd|usd|eur)|số tiền|đơn giá|tổng(?: tiền)?|giá trị|金額|總額|[$€₫])[ \t:：=]*$/iu
const currency=/^[ \t]*(?:VND\b|USD\b|HKD\b|EUR\b|đồng|₫|đ\b|元|港幣|港元)/iu
function numberOrAmount(raw:string, link:string|undefined, index:number, text:string){
  if(link)return link  // File and sheet IDs in links are not phone numbers.
  const before=text.slice(Math.max(0,index-64),index)
  const after=text.slice(index+raw.length,index+raw.length+16)
  if(!raw.startsWith('+')&&(amount.test(before)||currency.test(after)||
    /(?:^|[^a-z0-9])(?:po|pr|so|ar|ap|rf|wo|cn|dn|gr|inv|sku|req|ord|ref|txn)[-_]$/i.test(before)||/^(?:\d{4}-\d\d-\d\d|\d\d-\d\d-\d{4})$/.test(raw)))return raw
  return '[••••]'
}

export function maskLocal(value: string) {
  return value
    .replace(hkid, '[masked]')
    .replace(labelled, '$1[masked]')
    .replace(standalone,(raw,prefix)=>/^[ \t]*(?:po|pr|so|ar|ap|rf|wo|cn|dn|gr)-/i.test(raw)?raw:prefix+'[masked]')
    .replace(privateFields,'$1[masked]')
    .replace(personalName,(_raw,prefix,name)=>prefix+name.replace(/^\p{Lu}[\p{L}'’-]*(?:[ \t]+\p{Lu}[\p{L}'’-]*)+/u,'[masked]'))
    .replace(hanName,'$1[masked]')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, '[email]')
    .replace(/(https?:\/\/[^\s"<>“”]+|\[(?:HKID|PHONE|ID|ADDRESS|PERSON|ACCOUNT|EMAIL|UNKNOWN)_[\w:.-]+\])|\+?\d(?:[ .()-]{0,3}\d){7,}/gi,numberOrAmount)
    .replace(credential,'$1[••••]')
    .replace(/\b(?:bearer[ \t]+[\w./=+-]+|(?:sk-|pk-lf-|ghp_|github_pat_)[\w.-]{8,})/gi,'[••••]')
}

// Receipts, versions and opaque IDs must round-trip exactly for approval checks.
// Clean all ordinary text, including nested choices, summaries and filenames.
export function protectedHistory<T>(value:T):T{
  return JSON.parse(JSON.stringify(value,(key,item)=>{
    if(key==='discovery'&&item?.stage==='ready'&&item.ticket&&(item.review||item.execution)){
      const preview=[item.review,item.execution]
      // Never offer approval for a copy changed by on-device masking after reload.
      if(JSON.stringify(protectedHistory(preview))!==JSON.stringify(preview)){
        return {...item,review:undefined,execution:undefined,expires:undefined}
      }
    }
    if(typeof item!=='string')return item
    if(/^(?:id|selected|thread|project|ticket|fileKey|digest|evidenceDigest|conflictId|resume|hash)$/.test(key)
      &&/^[\w.-]+(?:\|[\w.-]+)*$/.test(item))return item
    return maskLocal(item)
  }))
}
