import { attachedGate, compileEdits, type Canvas, type Edit } from './canvasEdits'
import { validPath } from './supplier/flow'
import type { Tracker } from './supplier/types'

// Look only at this draft and the server-owned phase. Never send screenshots,
// message bodies or result rows to a model as a side effect of watching.
export function recommend(canvas:Canvas,vi:boolean,phase?:Tracker['phase']){
  const t=(v:string,e:string)=>vi?v:e
  const tip=(edit:Edit,reason:string)=>({change:compileEdits(canvas,[edit],vi),reason})
  const gate=(target:string,reason:string)=>tip({op:'add_review',target},reason)
  const {config:c,graph}=canvas
  if(c){
    if(phase&&['checkpoint','review','drafts'].includes(phase))return
    if(!validPath(c))return tip({op:'repair',target:''},t('Có cổng đang ngắt. Nối lại các bước trước khi chạy thử?','A connection is missing. Reconnect the steps before preview?'))
    if(!c.extract)return tip({op:'add_step',target:'extract'},t('Đọc trường hợp đồng ngay sau Ariba?','Extract contract fields directly after Ariba?'))
    if(c.mail&&c.mailSummary===false)return tip({op:'add_step',target:'summary'},t('Tóm tắt thư đến trước khi ghép hồ sơ?','Summarise email threads before matching records?'))
    if(c.gmail&&!c.verifySend)return gate('send',t('Bạn đang duyệt nội dung ở Gmail. Thêm một lần kiểm tra trước khi gửi từng thư?','Drafts are reviewed in Gmail. Add a final check before each delivery?'))
    if(c.gmail&&c.reviewDraft!==false&&c.verifySend)
      return tip({op:'remove_review',target:'gmail'},t('Hai bước liên tiếp cùng chờ duyệt. Chỉ duyệt từng thư tại Send?','Two reviews per reminder. Keep just the review at Send?'))
    if(!c.checks?.includes('join'))return gate('join',t('Kiểm tra các hồ sơ đã ghép trước khi lọc?','Review the matched records before filtering?'))
    if(!c.tools?.includes('dedupe'))return tip({op:'add_step',target:'dedupe'},t('Loại mã hợp đồng trùng trước khi xuất bảng?','Remove repeated contract IDs before the sheet?'))
    return
  }
  const out=graph.nodes.find(n=>n.data.skill==='output')
  if(out&&!attachedGate(graph,out))return gate(out.id,t('Kiểm tra kết quả trước khi xuất?','Review the final rows before releasing the output?'))
  if(!graph.nodes.some(n=>n.data.skill==='unique'||n.data.skill==='hitl'))
    return tip({op:'add_step',target:'unique'},t('Loại dòng trùng trong kết quả?','Remove duplicate rows from the result?'))
}
