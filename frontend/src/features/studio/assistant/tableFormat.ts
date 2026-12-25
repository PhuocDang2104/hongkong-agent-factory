const en=new Intl.NumberFormat('en-US')
const vn=new Intl.NumberFormat('vi-VN')

export function displayCell(key:string,value:unknown,vi:boolean){
  if(typeof value!=='number')return String(value??'—')
  return (key==='delta'&&value>0?'+':'')+(vi?vn:en).format(value)
}

export function columnName(key:string,source:string,vi:boolean){
  const labels:Record<string,[string,string]>={
    code:['Mã','Code'],invoice:['Số hóa đơn','Invoice'],billed:['Tiền hóa đơn','Invoice total'],
    amount:['Số tiền','Amount'],delta:['Chênh lệch','Difference'],acknowledged:['Phản hồi (phút)','Acknowledgment (min)'],
  }
  if(source==='orders'){
    labels.code=['Mã đơn mua hàng','Purchase order']
    labels.amount=['Giá trị PO','PO amount']
  }
  return labels[key]?.[vi?0:1]??key
}
