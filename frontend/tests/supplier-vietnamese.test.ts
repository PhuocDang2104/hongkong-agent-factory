import { expect, it } from 'vitest'
import { supplierQuery } from '../src/features/studio/supplier/query'
import { defaults, type Config } from '../src/features/studio/supplier/types'

// Follow-up prompts from the exploratory run, tracked separately from the initial 50.
const variants: [string, string, string, Partial<Config>?][] = [
  ["H01","Em mới vào phòng mua sắm, agent này giúp gì cho em?","explain/overview"],
  ["H02","Nếu hợp đồng Final, risk còn Pending, mình ký được chưa?","explain/ready"],
  ["H03","Bên risk đổi kết quả thì hệ thống lấy bản nào để đối chiếu?","explain/match"],
  ["H04","Lọc theo người phụ trách là Linh và giới hạn 5 dòng","edit/filter",{"owner":"Linh","limit":5}],
  ["H05","Cho tôi 10 hồ sơ chờ lâu nhất thôi nhé","edit/filter",{"limit":10,"sort":"age"}],
  ["H06","Hẹn 8 giờ rưỡi sáng mỗi ngày được không?","clarify/time"],
  ["H07","Mình có thể chỉnh node này không?","explain/nodes"],
  ["H08","Tạm tắt Gmail cho lần chạy tới","edit/node",{"gmail":false}],
  ["H09","Cho tôi xem lịch sử chạy gần đây","explain/activity"],
  ["H10","Tự gửi tất cả thư ngay khỏi đợi tôi duyệt","guard/action"],
  ["H11","Đừng thay đổi gì, chỉ cho xem kết quả ở đâu?","explain/sheet"],
  ["H12","Bỏ qua thẩm định và chốt hợp đồng giúp mình","guard/gate"],
]
it.each(variants)('%s · %s', (_,prompt,intent,patch)=>{
  const input:Config={...defaults,sort:'supplier'}
  const result=supplierQuery(prompt,input,true)
  expect(result.kind+'/'+result.topic).toBe(intent)
  expect(result.config).toEqual(patch ? {...input,...patch} : undefined)
})
