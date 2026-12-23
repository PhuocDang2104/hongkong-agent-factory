import type { Config, NodeId } from './types'

export type Block = { title: string; subtitle: string; detail: string; skill?: string }

export function supplierBlocks(config: Config, t: (vi: string, en: string) => string): Record<NodeId, Block> {
  return {
    ariba: {
      title: t('Hợp đồng Ariba', 'Ariba contracts'), subtitle: 'SAP Ariba',
      detail: t('Đọc mã hợp đồng và điều khoản trong phạm vi truy cập của bạn.', 'Read contract IDs and terms within your access scope.'),
    },
    risk: {
      title: t('Rủi ro', 'Risk platform'), subtitle: t('Thẩm định', 'Assessments'),
      detail: t('Tra cứu kết quả thẩm định, kể cả hồ sơ hết hạn hoặc thiếu dữ liệu.', 'Look up risk assessments, including expired or missing records.'),
    },
    suppliers: {
      title: t('Nhà cung cấp', 'Supplier list'), subtitle: 'RAG · Sheet',
      detail: t('Đối chiếu mã và trạng thái hoạt động của nhà cung cấp.', 'Check each supplier’s ID and current activity status.'),
    },
    mail: {
      title: t('Hộp thư', 'Mail inbox'), subtitle: t('Thư đến', 'Email threads'),
      detail: t('Đính kèm trao đổi liên quan để người phụ trách kiểm tra ngữ cảnh của hồ sơ.', 'Attach relevant email threads so reviewers can check the context of each case.'),
    },
    summary: {
      title: t('VNPT Tóm tắt', 'VNPT Summary'), subtitle: t('Tóm tắt thư', 'Email summary'),
      skill: 'Conversation Summarization',
      detail: t('Tóm tắt chuỗi thư và giữ mã hợp đồng để ghép với các nguồn khác.', 'Summarize each thread and retain the contract ID for matching.'),
    },
    extract: {
      title: 'VNPT Extract', subtitle: t('Trường dữ liệu', 'Contract fields'),
      skill: 'Information Extraction',
      detail: t('Bóc tách các trường của hợp đồng trước khi ghép hồ sơ.', 'Extract the contract fields used to match records across systems.'),
    },
    join: {
      title: t('Ghép hồ sơ', 'Match records'), subtitle: t('Theo mã', 'Join by ID'),
      detail: t('Ghép các nguồn theo mã hồ sơ và giữ liên kết về từng nguồn.', 'Combine matching records and preserve links back to each source.'),
    },
    filter: {
      title: t('Bộ lọc', 'Filter'), subtitle: t('Tối đa ' + config.limit + ' dòng', 'Up to ' + config.limit + ' rows'),
      detail: [
        t('Số ngày tối thiểu', 'Minimum days') + ' · ' + config.minDays,
        config.owner, config.activeOnly && t('Đang hoạt động', 'Active suppliers only'),
        config.readyOnly && t('Sẵn sàng ký', 'Ready to sign only'),
        t('Sắp xếp theo ', 'Sort by ') + (config.sort === 'age' ? t('thời gian chờ', 'age') : t('nhà cung cấp', 'supplier')),
      ].filter(Boolean).join(' · '),
    },
    sheet: {
      title: t('Bảng trạng thái', 'Status sheet'), subtitle: t('Có link nguồn', 'Source links'),
      detail: t('Xem tình trạng hợp đồng, rủi ro và nhà cung cấp cùng liên kết tới từng hồ sơ.', 'Review contracts, risk and supplier status with links to the original records.'),
    },
    ready: {
      title: t('Sẵn sàng ký', 'Ready to sign'), subtitle: t('Bạn kiểm tra', 'Human review'),
      detail: t('Bạn xác nhận đã kiểm tra danh sách. Việc ký hợp đồng vẫn do người có thẩm quyền thực hiện.', 'Review the list yourself. Contract signing stays with the authorized signer.'),
    },
    gmail: {
      title: t('Nháp Gmail', 'Gmail drafts'), subtitle: t('Sau ' + config.reminderDays + ' ngày', 'After ' + config.reminderDays + ' days'),
      detail: t('Soạn thư nhắc cho mỗi hồ sơ đang chờ đủ số ngày. Bạn có thể kiểm tra từng thư trước khi duyệt.', 'Prepare one reminder per eligible waiting case. Inspect each message before approving it.'),
    },
    approve: {
      title: t('Duyệt thư', 'Approval'), subtitle: t('Từng thư', 'Per email'),
      detail: t('Đọc, sửa, duyệt hoặc từ chối từng thư. Duyệt xong bạn vẫn cần bấm gửi.', 'Read, edit, approve or reject each draft. Approved messages still require a separate send action.'),
    },
    send: {
      title: t('Gửi', 'Send'), subtitle: t('Nội bộ', 'Internal only'),
      detail: t('Chỉ ghi nhận gửi nội bộ khi bạn bấm gửi trên thư đã duyệt.', 'Record internal delivery only when you choose Send on an approved message.'),
    },
  }
}

type Spot = { id: NodeId; order: number; position: { x: number; y: number }; pill: boolean; input: boolean; output: boolean }

// Keep source order and semantic links independent of the user's arrangement.
// A portrait board uses the same node IDs and a vertical chain with inline labels.
export function supplierLayout(config: Config, stacked = false) {
  const sources: NodeId[] = ['ariba', 'risk', 'suppliers']
  if (config.mail) sources.push('mail')
  const chain: NodeId[] = ['join', 'filter', 'sheet', 'ready']
  if (config.gmail) chain.push('gmail', 'approve', 'send')
  const summarize = config.mail && config.mailSummary !== false
  const tools = config.extract || summarize
  const branch = tools ? 310 : 190
  const spots: Spot[] = sources.map((id, i) => ({
    id, order: 0, input: false, output: true, pill: false,
    position: stacked ? { x: i * 112, y: 0 } : { x: 0, y: i * 152 },
  }))
  if (config.extract) spots.push({
    id: 'extract', order: 1, input: true, output: true, pill: false,
    position: stacked ? { x: 0, y: 113 } : { x: 155, y: 0 },
  })
  if (summarize) spots.push({
    id:'summary', order:1, input:true, output:true, pill:false,
    position: stacked ? { x:336, y:113 } : { x:155, y:456 },
  })
  chain.forEach((id, i) => spots.push({
    id, order: 2 + i, input: true, output: i < chain.length - 1, pill: stacked,
    position: stacked
      ? { x: (sources.length - 1) * 56 - 78, y: (tools ? 222 : 125) + i * 79 }
      : { x: branch + i * 150, y: (sources.length - 1) * 76 },
  }))
  const links: [NodeId, NodeId][] = []
  if (config.extract) links.push(['ariba', 'extract'])
  if (summarize) links.push(['mail', 'summary'])
  sources.forEach(id => links.push([id === 'ariba' && config.extract ? 'extract' :
    id === 'mail' && summarize ? 'summary' : id, 'join']))
  chain.slice(1).forEach((id, i) => links.push([chain[i], id]))
  return { spots, links }
}
