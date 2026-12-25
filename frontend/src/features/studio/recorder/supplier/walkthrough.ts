import type {CaseRow,SourceApp,Translate} from './types'

export type Action='read'|'contract'|'terms'|'lookup'|'assessment'|'registry'|'reference'|'record'|'decision'|'save'
export const example:readonly Action[]=['read','contract','terms','lookup','assessment','registry','reference','record','decision','save']
type Tool=SourceApp|'sheet'
export type Operation=Action|Tool
const appFor:Record<Action,Tool>={
  read:'teams',contract:'ariba',terms:'ariba',lookup:'risk',assessment:'risk',registry:'suppliers',
  reference:'sheet',record:'sheet',decision:'sheet',save:'sheet',
}
type Cue={app:Tool;op:Operation;action?:Action;detail:boolean;step:number;body:string;ms:number;explain:boolean}

// The recorded actions are rebound to the new contract. Opening a tab is browser navigation,
// not another learned action. All values and both decisions come from the Tracker projection.
export function walkthrough(row:CaseRow,actions:readonly Action[],agent:boolean,t:Translate):Cue[]{
  const {id,days,stage,vendorId,supplier,riskHistory,status,ownerName,ready}=row
  const latest=riskHistory.at(-1)
  const old=riskHistory.at(-2)
  const assessment=!latest?t(id+' chưa có đánh giá Risk. Cần bổ sung hồ sơ trước khi trình ký.',
      'No risk assessment was found for '+id+'. The record is incomplete.'):
    old?t('Risk v'+old.version+' ghi “'+old.status+'”, nhưng bản mới nhất là v'+latest.version+' · '+latest.status+'. Kết quả mới được dùng cho '+id+'.',
      'Risk v'+old.version+' said “'+old.status+'”. The latest assessment, v'+latest.version+' · '+latest.status+', applies to '+id+'.'):
    t('Bản Risk mới nhất của '+id+' là v'+latest.version+' · '+latest.status+'. Kết quả này chỉ áp dụng cho hợp đồng này.',
      id+' uses the latest assessment, v'+latest.version+' · '+latest.status+'. It applies only to this agreement.')
  const text:Record<Operation,[string,number]>={
    teams:['Teams',2700],
    read:[t('Người dùng lấy mã hợp đồng '+id+' của '+supplier+' từ tin nhắn Teams.',
      'The user takes contract '+id+' for '+supplier+' from the Teams message.'),3900],
    ariba:[t('Điều khoản hợp đồng được kiểm tra trong SAP Ariba.','SAP Ariba holds the original agreement.'),2700],
    contract:[t('Hợp đồng được tìm theo mã '+id+', vì một nhà cung cấp có thể có nhiều hợp đồng.',
      'The user looks up '+id+' by contract ID. One supplier can have several agreements.'),3300],
    terms:[t(id+' đang ở bước '+stage+', đã chờ '+days+' ngày. Mã nhà cung cấp là '+vendorId+'.',
      id+' is at '+stage+' and has waited '+days+' days. The supplier ID is '+vendorId+'.'),3200],
    risk:[t('Kết quả thẩm định được tra riêng cho từng hợp đồng.','Each contract has its own risk assessment.'),2450],
    lookup:[t('Mã '+id+' liên kết hợp đồng với hồ sơ thẩm định.','The same ID, '+id+', links the agreement to its assessment.'),2500],
    assessment:[assessment,3900],
    suppliers:[t('Mã '+vendorId+' được dùng để tra danh sách nhà cung cấp.',vendorId+' identifies the supplier in the register.'),2500],
    registry:[row.active?t(supplier+' vẫn đang hoạt động. Kết quả Risk vẫn phải xét theo mã hợp đồng.',
      supplier+' is active. The Risk decision still depends on the contract ID.'):
      t(supplier+' đã ngừng hoạt động. Hồ sơ phải được giữ lại.',supplier+' is inactive. The agreement must stay on hold.'),2950],
    sheet:[t('Mỗi hợp đồng được ghi vào một dòng riêng trong Sheets.','Each agreement gets its own row in Sheets.'),2700],
    reference:[t('Cột A lưu mã '+id+' để tránh ghi trùng.','Column A stores '+id+' to check for duplicates.'),2100],
    record:[t('Các cột tiếp theo lưu nhà cung cấp, giai đoạn và số ngày chờ.','The next columns store the supplier, stage and days waiting.'),2300],
    decision:[t('Kết quả Risk và người phụ trách được ghi kèm liên kết về từng nguồn.',
      'The assessment and owner are recorded with links to the source records.'),2800],
    save:[ready?t('Hợp đồng đã chốt, Risk đã duyệt và nhà cung cấp còn hoạt động. '+id+' đủ điều kiện trình ký.',
      'The terms are final, Risk has cleared the agreement and the supplier is active. '+id+' is ready to sign.'):
      row.eligible?t(id+' chưa thể trình ký. Hồ sơ đã chờ '+days+' ngày nên cần nhắc '+ownerName+' cập nhật tiến độ.',
        id+' cannot go for signature yet. After '+days+' days, a reminder is due for '+ownerName+'.'):
        t(id+' · '+status+'. Hồ sơ chưa đến hạn nhắc.',id+' · '+status+'. A reminder is not due yet.'),4200],
  }
  const cues:Cue[]=[]
  let app:Tool='teams',detail=false
  function add(op:Operation,step:number,action?:Action){
    const [body,ms]=text[op]
    cues.push({app,op,step,action,detail,body,ms,explain:!agent||op==='assessment'||op==='save'})
  }
  actions.forEach((action,i)=>{
    const next=appFor[action]
    if(next!==app){
      add(next,i+1)
      app=next
      detail=app==='suppliers'
    }
    add(action,i+1,action)
    if(action==='contract'||action==='lookup')detail=true
  })
  return cues
}
