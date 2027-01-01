import { equal, type Outcome, type ParameterEdit } from '../shared'
import { type Config } from './types'

type Field = ParameterEdit['target']
type Counts = {rows:number; drafts:number}
type Preview = {before:Counts|null; after:Counts|null; affected:number|null; externalWrites:number}
type Change = {field:Field; anchor:string; unit:string|null; before:Config[Field]; after:Config[Field]}
export type Proposal = {
  id:string; baseRevision:number; proposalRef:string; changes:Change[]; preview:Preview
}
export type ProposalReply = Partial<Omit<Proposal,'id'>> & {editVersion?:number; outcome?:Outcome}
export type SaveResult = 'verified'|'stale'|'unverified'
type Proof = {id:string; savedRevision:number; status:string; confirmationDigest:string}

const fields:Record<Field,[string,string]>={
  minDays:['Số ngày chờ tối thiểu','Min. days waiting'], limit:['Số dòng tối đa','Row limit'],
  activeOnly:['Chỉ nhà cung cấp hoạt động','Active suppliers only'],
  readyOnly:['Chỉ hồ sơ sẵn sàng ký','Ready to sign only'], sort:['Sắp xếp','Sort by'],
  reminderDays:['Số ngày chờ để nhắc','Days before reminders'], language:['Ngôn ngữ thư','Draft language'],
}
const name=(key:string,vi:boolean)=>Object.hasOwn(fields,key)?fields[key as Field][vi?0:1]:''
const display=(value:Config[Field],vi:boolean)=>{
  if(typeof value==='boolean')return value?(vi?'Bật':'On'):(vi?'Tắt':'Off')
  if(value==='supplier')return vi?'Nhà cung cấp':'Supplier'
  if(value==='age')return vi?'Chờ lâu nhất':'Longest wait'
  if(value==='en')return vi?'Tiếng Anh':'English'
  if(value==='vi')return vi?'Tiếng Việt':'Vietnamese'
  return String(value)
}

export function formParameters(before:Config,after:Config){
  return (Object.keys(fields) as Field[]).filter(key=>before[key]!==after[key])
    .map(target=>({target,value:after[target]}) as ParameterEdit)
}

export function toProposal(answer:ProposalReply,before:Config,revision:number):Proposal|undefined{
  const {changes,preview,proposalRef,baseRevision}=answer
  if(answer.outcome?.kind!=='proposed'||answer.outcome.nextAction!=='confirm'||answer.editVersion!==2||
    baseRevision!==revision||!proposalRef||!Array.isArray(changes)||!changes.length||changes.length>6||
    !preview||preview.externalWrites!==0||new Set(changes.map(c=>c.field)).size!==changes.length||
    changes.some(c=>!Object.hasOwn(fields,c.field)||c.before!==before[c.field]||c.after===c.before||
      typeof c.after!==typeof c.before))return
  return {proposalRef,baseRevision,changes,preview,id:crypto.randomUUID()}
}

export function reconcileReceipt(proposal:Proposal,revision:number,items:Record<string,unknown>,proof?:Proof):SaveResult{
  const receipt=items.trackerEdit as (Proof & Pick<Proposal,'changes'|'preview'>)|undefined
  const config=items.supplierConfig as Config|undefined
  if(revision>proposal.baseRevision+1)return 'stale'
  if(!receipt||!config||revision!==proposal.baseRevision+1||receipt.savedRevision!==revision||
    receipt.id!==proposal.id||receipt.status!=='verified'||!receipt.confirmationDigest||
    (proof&&(proof.savedRevision!==revision||proof.id!==receipt.id||proof.status!=='verified'||
      proof.confirmationDigest!==receipt.confirmationDigest))||
    !equal(receipt.changes,proposal.changes)||!equal(receipt.preview,proposal.preview)||
    proposal.changes.some(c=>config[c.field]!==c.after))return 'unverified'
  return 'verified'
}

export function describeChanges(changes:Proposal['changes'],vi:boolean){
  return changes.map(c=>name(c.field,vi)+' · '+display(c.before,vi)+' → '+display(c.after,vi)).join('\n')
}
export function describeImpact({before,after,affected}:Preview,vi:boolean){
  if(!before||!after)return vi?'Chưa có dữ liệu để xem trước.':'No data to preview.'
  return vi?'Số dòng '+before.rows+' → '+after.rows+' · Thư nháp '+before.drafts+' → '+after.drafts+
    '\n'+affected+' hồ sơ bị ảnh hưởng. Chưa gửi thư.':
    'Rows '+before.rows+' → '+after.rows+' · Drafts '+before.drafts+' → '+after.drafts+
    '\n'+affected+(affected===1?' record':' records')+' affected. No mail sent.'
}

export function trackerMessage(reason:string,vi:boolean,field=''){
  const t=(v:string,e:string)=>vi?v:e
  switch(reason){
    case 'unsupported_language':return t('Hiện chỉ soạn được thư bằng tiếng Anh và tiếng Việt.',
      'Drafts are available in English and Vietnamese only.')
    case 'conflicting_values':return name(field,vi)+' · '+t('Có nhiều giá trị khác nhau. Bạn muốn dùng giá trị nào?',
      'The values conflict. Which one should I use?')
    case 'incomplete_parameters':return t('Mình chưa ghép được từng giá trị với một bước. Hãy ghi rõ từng điều kiện.',
      'I couldn’t match every value to a step. Please specify each condition.')
    case 'review_locked':return t('Hãy hoàn tất lượt duyệt hiện tại trước khi sửa.','Finish the current review before editing.')
    case 'manual_action_required':return t('Bạn cần tự duyệt, ký hoặc gửi. Pip không thể bỏ qua bước xác nhận.',
      'Approval, signature and sending require a person. Pip cannot bypass these checks.')
    case 'edit_permission_required':return t('Tài khoản này không có quyền chỉnh Tracker.','This account cannot edit Tracker.')
    case 'already_configured':return t('Bản nháp đã dùng cài đặt này.','The draft already uses these settings.')
    case 'unsupported_parameter':
    case 'unsupported_operator':return t('Tracker chưa hỗ trợ thay đổi này. Hãy kiểm tra các cài đặt trên Canvas.',
      'Tracker cannot make this change. Check the available settings on Canvas.')
    case 'incomplete_workflow':return t('Hãy khôi phục các bước và đường nối trước.','Restore missing steps and connections first.')
    case 'invalid_parameter_value':
    case 'missing_value':return name(field,vi)+' '+t('Bạn muốn đặt giá trị nào?','Which value should I use?')
    case 'edit_upgrade_required':return t('Hãy tải lại Studio để dùng phiên bản chỉnh sửa mới.',
      'Reload Studio to use the new editing version.')
    case 'stale':
    case 'catalog_changed':
    case 'revision_changed':return t('Bản nháp đã thay đổi hoặc đề xuất đã hết hạn. Hãy xem lại yêu cầu.',
      'The draft changed or the proposal expired. Review your request again.')
    case 'unverified':return t('Chưa xác minh được bản đã lưu. Hãy tải lại trước khi chạy.',
      'Save could not be verified. Reload before running.')
    case 'verified':return t('Đã lưu và kiểm tra lại bản nháp. Chưa chạy quy trình.',
      'Draft saved and verified. The workflow has not run.')
    default:return t('Chưa kiểm tra được yêu cầu. Hãy thử lại.','I couldn’t check this request. Try again.')
  }
}
