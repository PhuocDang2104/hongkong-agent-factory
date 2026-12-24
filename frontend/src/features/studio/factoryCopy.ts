import type { Studio, Task } from './model'
import type { Revision, Session } from './factory'
import { sessionRequest, sessionTitle } from './presets'

const teams: Record<string, [string, string, string, string]> = {
  product: ['Sản phẩm và kinh doanh', 'Sản phẩm', 'Phạm vi', 'Tìm hiểu nhu cầu, xác định vấn đề và thống nhất phạm vi cùng tiêu chí nghiệm thu.'],
  architecture: ['Kiến trúc giải pháp', 'Kiến trúc', 'Thiết kế', 'Đánh giá hạ tầng, chọn công cụ có thể tái sử dụng và thiết kế workflow tích hợp.'],
  engineering: ['Kỹ thuật phần mềm', 'Kỹ thuật', 'Phát triển', 'Kết hợp các module, phát triển giao diện, mô hình dữ liệu và tính năng.'],
  quality: ['Chất lượng và rủi ro', 'Rủi ro', 'Kiểm tra', 'Kiểm tra tính năng, bảo mật, quyền truy cập và việc tuân thủ quy định.'],
  operations: ['Vận hành nền tảng', 'Vận hành', 'Phát hành', 'Đóng gói, triển khai, giám sát, quản lý phiên bản và bảo trì công cụ trên hạ tầng doanh nghiệp.'],
}

export const teamLabel = (id: string, part: 0 | 1 | 2, fallback: string, vi: boolean) =>
  vi ? teams[id]?.[part] ?? fallback : fallback

export function roomCopy<R extends Studio['rooms'][number]>(r: R, vi: boolean) {
  const team = teams[r.id]
  return vi && team ? { ...r, name: team[0], responsibility: team[3] } : r
}

const positions: Record<string, string> = {
  'Business Analyst': 'Chuyên viên phân tích nghiệp vụ', 'Project Manager': 'Quản lý dự án',
  Architect: 'Kiến trúc sư giải pháp', Orchestrator: 'Điều phối viên',
  'UI/UX Designer': 'Nhà thiết kế UI/UX', Developer: 'Lập trình viên', 'AI Engineer': 'Kỹ sư AI',
  'QA Engineer': 'Kỹ sư QA', 'Security Engineer': 'Kỹ sư bảo mật', 'DevOps Engineer': 'Kỹ sư DevOps',
}
export const positionLabel = (role: string, vi: boolean) => vi ? positions[role] ?? role : role

const states: Record<string, string> = {
  Done: 'Hoàn tất', Working: 'Đang làm', Queued: 'Đang chờ', Idle: 'Sẵn sàng', Stopped: 'Đã dừng',
  All: 'Tất cả', Started: 'Đã bắt đầu', Completed: 'Đã hoàn tất', started: 'đã bắt đầu', completed: 'đã hoàn tất',
  Manual: 'Thủ công', Scheduled: 'Theo lịch', Fox: 'Cáo', Owl: 'Cú', Cat: 'Mèo', Raccoon: 'Gấu mèo', Penguin: 'Chim cánh cụt',
}
export const stateLabel = (value: string, vi: boolean) => vi ? states[value] ?? value : value

const lesson: Record<string, [string, string]> = {
  iris: ['Xác định nội dung bản tin', 'Tìm tin ngành mới từ ba nguồn mẫu.'],
  ava: ['Đặt tiêu chí nghiệm thu', 'Loại các tin trùng lặp và các tin đã biết.'],
  owen: ['Xác định các trường tin', 'Xác định nguồn, chủ đề, tiêu đề và ngày đăng.'],
  atlas: ['Thiết kế workflow', 'Gộp bài viết, nhãn ảnh và RSS trước khi so sánh tiêu đề.'],
  mia: ['Thiết kế không gian làm việc', 'Hiển thị đầu vào, đầu ra của từng bước và bản tin hằng ngày.'],
  kai: ['Tạo công cụ theo dõi tin', 'Hỗ trợ ghi chú, tìm kiếm và xuất dữ liệu trên máy.'],
  nova: ['Đối chiếu tiêu đề', 'Lọc tin mẫu dựa trên nhãn và các tin đã biết.'],
  theo: ['Kiểm thử bản tin', 'Kiểm tra xem tám tin đầu vào có cho ra năm tin mới hay không.'],
  zara: ['Kiểm tra nơi lưu dữ liệu', 'Giữ các nguồn tin và phản hồi mô phỏng trong trình duyệt.'],
  jude: ['Phát hành Industry Radar', 'Áp dụng workflow cho agent và chuẩn bị công cụ theo dõi ngoại tuyến.'],
}

export function lessonCopy(task: Task, vi: boolean) {
  const copy = lesson[task.agent]
  return vi && copy ? { ...task, title: copy[0], detail: copy[1] } : task
}

export const workerRoles: Record<string, [string, string, string]> = {
  iris: ['Yêu cầu', 'Xác định nhu cầu', 'Đặc tả'],
  ava: ['Phạm vi sản phẩm', 'Kiểm tra phạm vi', 'Tiêu chí nghiệm thu'],
  owen: ['Định nghĩa trường', 'Ánh xạ trường', 'Mô hình dữ liệu'],
  atlas: ['Module có sẵn', 'Chọn module', 'Kiến trúc'],
  mia: ['Trường dữ liệu', 'Thiết kế bố cục', 'Biểu mẫu'],
  kai: ['Cấu trúc dữ liệu', 'Kết hợp các trường', 'Trình chỉnh sửa'],
  nova: ['Tìm kiếm và tính tổng', 'Lập kế hoạch tự động hóa', 'Tìm kiếm và tính tổng'],
  theo: ['Dữ liệu kiểm thử', 'Kiểm tra độ bao phủ', 'Kế hoạch kiểm thử'],
  zara: ['Quy tắc truy cập', 'Kiểm tra quyền', 'Đánh giá rủi ro'],
  jude: ['Trạng thái bản dựng', 'Chuẩn bị phiên bản', 'Ghi chú phát hành'],
}

export function buildCopy(s: Session, rev: Revision, version: number) {
  const title = sessionTitle(s, true, rev)
  const spec = rev.spec
  const layout = { Table: 'bảng dữ liệu', Board: 'bảng trạng thái', Calculator: 'máy tính' }[spec.layout]
  const modules = [layout, spec.search && 'tìm kiếm', spec.csv && 'CSV', spec.summary && 'tổng hợp'].filter(Boolean).join(' · ')
  const fields = spec.fields.map(f => f.name).join(', ')
  return [
    ['iris', 'Ghi nhận yêu cầu cho ' + title, sessionRequest(s, true, rev)],
    ['ava', 'Xác nhận phạm vi và tiêu chí nghiệm thu', spec.fields.length + ' trường · ' + modules],
    ['owen', 'Thiết lập mô hình dữ liệu', fields],
    ['atlas', 'Chọn module có thể tái sử dụng', modules],
    ['mia', 'Thiết lập bố cục ' + layout, 'Áp dụng màu ' + spec.accent + ' và điều chỉnh biểu mẫu theo kích thước màn hình.'],
    ['kai', 'Tạo trình chỉnh sửa bản ghi', 'Kết nối các trường với thao tác tạo, sửa và xóa bản ghi.'],
    ['nova', 'Cấu hình công cụ dữ liệu', modules],
    ['theo', 'Kiểm tra cấu hình công cụ', 'Kiểm tra lại các trường trong cấu hình đã đóng gói.'],
    ['zara', 'Kiểm tra chế độ ngoại tuyến', 'Xác nhận giới hạn truy cập mạng và phạm vi chạy mã.'],
    ['jude', 'Đóng gói phiên bản ' + version, 'Tạo tệp HTML độc lập cho ' + title + '.'],
  ] as const
}
