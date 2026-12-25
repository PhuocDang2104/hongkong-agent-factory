// Run from frontend in the cloud QA image with Playwright. The diagram has no network dependencies.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
const { chromium } = createRequire(join(process.cwd(), 'package.json'))('@playwright/test')
const target = dirname(fileURLToPath(import.meta.url))
const save = (ext, data) => writeFileSync(join(target,'pip-factory.'+ext), data)
const W=1540, H=3020
const title='01  Luồng nhà máy / Pip và Agentic Factory'
const description='Đọc từ trên xuống. Nét đứt chỉ dữ liệu tham chiếu hoặc bước cần người dùng thực hiện riêng.'
const palette={
  dept: ['#EAF1FF','#93AFF2','#2157CD'],
  step: ['#FFFFFF','#C5D3E5','#112846'],
  gate: ['#FFF4DD','#EFBE76','#A4540A'],
  ref:  ['#F2EDFF','#B8A3F3','#6742B6'],
  ok:   ['#E2F8F2','#82CDBD','#007868'],
  stop: ['#FFEEEF','#EDACB2','#A72B42'],
}
const blue=palette.dept[2], purple=palette.ref[2], green=palette.ok[2], amber=palette.gate[2], grey='#566D88'
const bands=[
  [139,646,'01  TIẾP NHẬN YÊU CẦU'],
  [814,771,'02  NGUỒN VÀ CHIẾN LƯỢC'],
  [1620,777,'03  XÂY DỰNG VÀ KIỂM THỬ'],
  [2436,556,'04  LƯU VÀ PHÁT HÀNH'],
]
const boxes=new Map(), edges=[]
function node(id,x,y,heading,detail='',style='step',shape='box',w=340,h=86){
  if(boxes.has(id)) throw Error(id)
  boxes.set(id,{id,x,y,heading,detail,style,shape,w,h})
}
const gate=(id,x,y,heading,detail='',w=380,h=126)=>node(id,x,y,heading,detail,'gate','diamond',w,h)
const db=(id,x,y,heading,detail)=>node(id,x,y,heading,detail,'ref','db',332,98)
function edge(a,b,points,label='',lx=0,ly=0,color=blue,dash=false){
  edges.push({a,b,points,label,lx,ly,color,dash})
}
function down(a,b,label='',color=blue,dash=false){
  const u=boxes.get(a),v=boxes.get(b), t=u.y+u.h/2, s=v.y-v.h/2
  if(u.x!==v.x || t>=s)throw Error(a+' to '+b)
  edge(a,b,[[u.x,t],[v.x,s]],label,u.x,(t+s)/2,color,dash)
}
function across(a,b,label='',color=blue,dash=false){
  const u=boxes.get(a),v=boxes.get(b), dir=Math.sign(v.x-u.x)
  if(u.y!==v.y)throw Error(a+' to '+b)
  const left=u.x+dir*u.w/2,right=v.x-dir*v.w/2
  edge(a,b,[[left,u.y],[right,v.y]],label,(left+right)/2,u.y-16,color,dash)
}

// One assistant. A question or a Canvas edit never silently creates another agent.
node('INPUT',770,200,'Pip · New Agent · Query','','dept','input',380,72)
gate('INTENT',770,344,'Cần làm gì?')
node('CHAT',280,344,'Pip trả lời','Giải thích và gợi ý cách làm','ok','sub')
node('EDIT',1260,344,'Chỉnh trên Canvas','Đọc các bước và đường nối','dept','sub')
gate('CLEAR',770,520,'Đã rõ yêu cầu?')
node('ASK',280,520,'Pip hỏi thêm','Làm rõ thông tin còn thiếu')
node('PREVIEW',1260,520,'Xem thay đổi','Xác nhận nếu thao tác cần duyệt')
db('HISTORY',280,700,'Bộ nhớ hội thoại','30 lượt gần nhất và phần tóm lược')
node('BRIEF',770,700,'Xem lại yêu cầu','Mục tiêu, đầu vào và đầu ra','dept')
node('EDITED',1260,700,'Bản nháp đã cập nhật','Có thể hoàn tác trên Canvas','ok','end')
down('INPUT','INTENT')
across('INTENT','CHAT','Hỏi đáp',green)
across('INTENT','EDIT','Sửa agent')
down('INTENT','CLEAR','Tạo mới')
across('CLEAR','ASK','Chưa rõ',amber)
edge('ASK','CLEAR',[[280,563],[280,608],[675,608],[675,551.5]],'Bổ sung',467,592,grey,true)
down('CLEAR','BRIEF','Có')
across('HISTORY','BRIEF','',purple,true)
down('EDIT','PREVIEW')
down('PREVIEW','EDITED','Áp dụng',green)

// The shared state holds a scoped projection. Recipe generation cannot introduce connectors.
db('CATALOG',280,914,'Enterprise RAG','Lược đồ · Quan hệ · Chính sách')
node('RETRIEVE',770,914,'Retrieve · FactoryState','Tập hợp ngữ cảnh theo quyền','dept')
db('SKILLS',1260,914,'Thư viện skill','Vector cục bộ · Quan hệ phụ thuộc')
node('PLAN',770,1048,'Plan · Thiết kế quy trình','Chọn nguồn và các nhánh xử lý','dept')
node('MISSING',1260,1048,'Cần thêm quyền hoặc API','Pip đề xuất thu hẹp phạm vi','ref','end',360)
gate('CHOICE',770,1173,'Có skill phù hợp?','',380,112)
node('REUSE',385,1280,'Dùng lại skill','Cấu hình hoặc ghép skill có sẵn')
node('CREATE',1155,1280,'Tạo skill mới','Ghép 1–8 phép xử lý văn bản','ref','sub')
node('DAG',770,1376,'Biên dịch DAG','Kiểm tra kiểu dữ liệu và liên kết','step','box',362,80)
gate('CRITIC',770,1506,'Critique','Khớp yêu cầu?')
node('REFINE',280,1506,'Refine · Sửa kế hoạch','Điều chỉnh theo lỗi đã phát hiện','dept')
node('RETURN',1260,1506,'Trở lại hội thoại','Pip hỏi khi chưa rõ hoặc vẫn lỗi','stop','end')
down('BRIEF','RETRIEVE','Xác nhận tạo agent')
across('CATALOG','RETRIEVE','',purple,true)
across('SKILLS','RETRIEVE','',purple,true)
down('RETRIEVE','PLAN')
across('PLAN','MISSING','Thiếu kết nối',amber)
down('PLAN','CHOICE','Khả thi')
edge('CHOICE','REUSE',[[580,1173],[385,1173],[385,1237]],'Có',476,1157)
edge('CHOICE','CREATE',[[960,1173],[1155,1173],[1155,1237]],'Chưa có',1060,1157)
edge('REUSE','DAG',[[385,1323],[385,1376],[589,1376]])
edge('CREATE','DAG',[[1155,1323],[1155,1376],[951,1376]])
down('DAG','CRITIC')
across('CRITIC','REFINE','Có thể sửa',amber)
edge('REFINE','PLAN',[[110,1506],[84,1506],[84,1048],[600,1048]],'Thử lại một lần',340,1032,blue)
across('CRITIC','RETURN','Cần hỏi lại',amber)

// The three specs are parallel deliverables belonging to one engineering department.
db('STATE',280,1816,'BuildState','Đặc tả và kết quả dùng chung')
node('PRODUCT',770,1697,'Product & Business','Yêu cầu và tiêu chí nghiệm thu','dept')
node('ARCH',770,1816,'Solution Architecture','Hợp đồng dữ liệu và kế hoạch dựng','dept', 'box',362)
gate('POLICY',1260,1816,'Decision Model','Đủ quyền và skill?',380,110)
node('DENIED',1260,1943,'BLOCKED','Thiếu quyền hoặc skill bị thu hồi','stop','end')
node('ENG',770,1943,'Software Engineering','PROPOSE · Phân việc theo đặc tả','dept')
node('UI',310,2063,'Giao diện','UISpec')
node('TOOLS',770,2063,'Logic và SkillLock','ToolSpec')
node('FLOW',1230,2063,'Kết nối các bước','WorkflowSpec')
node('QA',770,2195,'Quality & Risk','Kiểm thử và đối chiếu chính sách','dept')
gate('PASS',770,2321,'Kết quả đạt?')
node('BLOCK',1260,2321,'BLOCKED','Dừng bản dựng chưa đạt','stop')
down('CRITIC','PRODUCT','Đạt')
across('STATE','ARCH','',purple,true)
down('PRODUCT','ARCH','CONFIRM')
across('ARCH','POLICY','Enterprise')
down('POLICY','DENIED','Không',amber)
edge('POLICY','ENG',[[1165,1843.5],[1165,1881],[925,1881],[925,1900]],'Có',1005,1865)
down('ARCH','ENG','Studio public')
edge('ENG','UI',[[770,1986],[770,2003],[310,2003],[310,2020]])
down('ENG','TOOLS')
edge('ENG','FLOW',[[770,1986],[770,2003],[1230,2003],[1230,2020]])
edge('UI','QA',[[310,2106],[310,2128],[680,2128],[680,2152]])
down('TOOLS','QA','BUILD')
edge('FLOW','QA',[[1230,2106],[1230,2128],[860,2128],[860,2152]])
down('QA','PASS')
across('PASS','BLOCK','Không',amber)
edge('BLOCK','ARCH',[[1430,2321],[1500,2321],[1500,1757],[895,1757],[895,1773]],'Sửa và thử lại',1245,1741,grey,true)

// The public path ends at a draft. Enterprise release requires a separate approval and Apply.
node('TESTED',770,2530,'TESTED','Đã qua kiểm thử phía máy chủ','ok')
node('CANVAS',280,2530,'Studio public · Canvas','Chạy thử trên hai bộ dữ liệu mẫu','ok')
node('OPS',1260,2530,'Platform Operations','Enterprise · Tạo ReleaseManifest','ok','box',370)
gate('PROBE',280,2662,'Chạy thử đạt?','',364,112)
node('SAVEFAIL',770,2662,'Chưa lưu bản nháp','Xem lỗi trên Canvas','stop','end')
node('APPROVED',1260,2662,'APPROVED','Đã duyệt và chờ Apply','ok')
node('SAVED',280,2798,'Lưu bản nháp','Thêm skill mới vào thư viện','ok')
gate('AUTH',1260,2798,'Quyền và bản thử','còn hợp lệ?',380,122)
node('HOLD',770,2798,'Dừng phát hành','Giữ nguyên phiên bản đang chạy','stop','end')
node('RUN',280,2930,'Run · Chạy agent','Tạm dừng tại bước cần người duyệt','ok','end',374)
node('RELEASE',1260,2930,'APPLIED','Cập nhật bản phát hành tại bàn','ok','end',374)
down('PASS','TESTED','Có',green)
across('TESTED','CANVAS','Chạy thử',green)
across('TESTED','OPS','Duyệt',green)
down('CANVAS','PROBE','',green)
across('PROBE','SAVEFAIL','Không',amber)
down('PROBE','SAVED','Có',green)
down('SAVED','RUN','Người dùng chọn Run',green,true)
down('OPS','APPROVED','',green)
down('APPROVED','AUTH','Apply',green)
across('AUTH','HOLD','Không',amber)
down('AUTH','RELEASE','Có',green)

// SVG, diagrams.net and Mermaid share node IDs and edges. Include text, not raster labels, in the PDF.
const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const xml=['<?xml version="1.0" encoding="UTF-8"?>','<mxfile host="app.diagrams.net" compressed="false">',
  '<diagram id="pip" name="'+esc(title)+'"><mxGraphModel grid="0" page="1" pageScale="1" pageWidth="'+W+'" pageHeight="'+H+'" background="#ffffff" connect="1" arrows="1" guides="1"><root>',
  '<mxCell id="0"/><mxCell id="1" parent="0"/>']
const mer=['flowchart TD']
const svg=['<?xml version="1.0" encoding="UTF-8"?>',
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Arial, sans-serif" role="img" aria-labelledby="name description">`,
  '<title id="name">ATOMS · '+esc(title)+'</title><desc id="description">'+esc(description)+'</desc>','<defs>']
for(const c of [blue,purple,green,amber,grey])svg.push(
  `<marker id="arr${c.slice(1)}" markerWidth="6" markerHeight="6" refX="5.8" refY="3" orient="auto"><path d="M0 0L6 3L0 6Z" fill="${c}"/></marker>`)
svg.push('</defs>',`<rect width="${W}" height="${H}" fill="white"/>`)
function cell(id,value,style,x,y,w,h){
  xml.push(`<mxCell id="${id}" parent="1" vertex="1" value="${esc(value)}" style="${style}"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`)
}
function text(x,y,s,size,c,weight=700,align='middle'){
  return `<text x="${x}" y="${y}" font-size="${size}" fill="${c}" font-weight="${weight}" text-anchor="${align}">${esc(s)}</text>`
}
function heading(id,x,y,s,size,c,w,weight=700){
  svg.push(text(x,y,s,size,c,weight,'start'))
  cell(id,s,`text;html=0;align=left;verticalAlign=middle;strokeColor=none;fillColor=none;fontSize=${size};fontColor=${c};fontStyle=${weight===700?1:0};spacing=0;`,x,y-size*.84,w,size)
}
heading('brand',46,65,'ATOMS',34,blue,160)
heading('title',220,65,title,34,palette.step[2],1220)
heading('intro',48,110,description,20,grey,1440,400)
for (const [i,[y,h,s]] of bands.entries()){
  const c=i===3?'#F1F9F7':'#F5F8FD'
  svg.push(`<rect x="60" y="${y}" width="1420" height="${h}" rx="19" fill="${c}"/>`)
  cell('zone'+i,'','rounded=1;absoluteArcSize=1;arcSize=38;fillColor='+c+';strokeColor=none;connectable=0;locked=1;',60,y,1420,h)
  heading('part'+i,86,y+38,s,20,i===3?green:blue,466)
}
const pts=points=>points.map(p=>p.join(',')).join(' ')
for(const {a,b,points,color,dash} of edges)svg.push(
  `<polyline id="path-${a}-${b}" points="${pts(points)}" fill="none" stroke="${color}" stroke-linejoin="round" stroke-width="2.3"${dash?' stroke-dasharray="7 6"':''} marker-end="url(#arr${color.slice(1)})"/>`)
const drawShapes={box:'rounded=0',input:'shape=parallelogram;fixedSize=1;size=16',diamond:'rhombus',sub:'shape=process;size=0.035',db:'shape=cylinder3;size=10;boundedLbl=1;backgroundOutline=1',end:'rounded=1;absoluteArcSize=1;arcSize=110'}
const mShapes={box:['[',']'],input:['[/','/]'],diamond:['{','}'],sub:['[[',']]'],db:['[(',')]'],end:['([','])']}
for (const {id,x,y,w,h,heading:head,detail,style,shape} of boxes.values()){
  const [fill,stroke,color]=palette[style],l=x-w/2,r=x+w/2,t=y-h/2,b=y+h/2
  const paint=`stroke="${stroke}" fill="${fill}" stroke-width="1.8"`
  svg.push(`<g id="${id}" data-node="${shape}">`)
  if(shape==='diamond')svg.push(`<polygon points="${pts([[l,y],[x,t],[r,y],[x,b]])}" ${paint}/>`)
  else if(shape==='input')svg.push(`<polygon points="${pts([[l+16,t],[r,t],[r-16,b],[l,b]])}" ${paint}/>`)
  else if(shape==='db')svg.push(`<path d="M${l} ${t+10} a${w/2} 10 0 0 1 ${w} 0 V${b-10} a${w/2} 10 0 0 1 -${w} 0Z" ${paint}/><path d="M${l} ${t+10} a${w/2} 10 0 0 0 ${w} 0" fill="none" stroke="${stroke}" stroke-width="1.8"/>`)
  else{
    svg.push(`<rect x="${l}" y="${t}" width="${w}" height="${h}" rx="${shape==='end'?h/2:0}" ${paint}/>`)
    if(shape==='sub')svg.push(`<path d="M${l+11} ${t}v${h} M${r-11} ${t}v${h}" stroke="${stroke}" stroke-width="2"/>`)
  }
  const mid=shape==='db'?y+6:y
  svg.push(text(x,mid+(detail?-5.5:7.5),head,22,color))
  if(detail)svg.push(text(x,mid+21,detail,17,'#3B516D',400))
  svg.push('</g>')
  const value='<b>'+esc(head)+'</b>'+(detail?'<br><span style="font-size:17px;color:#3B516D">'+esc(detail)+'</span>':'')
  cell(id,value,`${drawShapes[shape]};html=1;whiteSpace=wrap;align=center;verticalAlign=middle;fillColor=${fill};strokeColor=${stroke};strokeWidth=1.8;fontColor=${color};fontSize=22;`,l,t,w,h)
  const [start,end]=mShapes[shape]
  mer.push('  '+id+start+'"'+esc(head)+(detail?'<br/>'+esc(detail):'')+'"'+end)
}
const browser=await chromium.launch({args:['--no-sandbox']})
const page=await browser.newPage({viewport:{width:W,height:H},deviceScaleFactor:2})
const widths=await page.evaluate(labels=>{
  const ctx=document.createElement('canvas').getContext('2d')
  ctx.font='bold 16px Arial, sans-serif'
  return labels.map(s=>Math.ceil(ctx.measureText(s).width)+11)
},edges.map(e=>e.label))
function port(key,id,[x,y]){
  const n=boxes.get(id)
  return `${key}X=${.5+(x-n.x)/n.w};${key}Y=${.5+(y-n.y)/n.h};${key}Perimeter=0;`
}
for (const [i,e] of edges.entries()){
  const {a,b,points,label,ly,color,dash}=e
  const short=points.length===2 && points[0][0]===points[1][0] && points[1][1]-points[0][1]<54
  const lx=short?e.lx+widths[i]/2+10:e.lx
  // Short vertical links keep the label beside the shaft so the arrowhead stays visible.
  if(label){
    const w=widths[i]
    svg.push(`<g id="tag-${a}-${b}" data-tag=""><rect x="${lx-w/2}" y="${ly-11}" width="${w}" height="22" rx="5" fill="white"/>`,text(lx,ly+5.5,label,16,color),'</g>')
  }
  const style=`edgeStyle=none;rounded=0;html=0;endArrow=block;endFill=1;strokeColor=${color};fontSize=16;fontStyle=1;fontColor=${color};labelBackgroundColor=#FFFFFF;strokeWidth=2.3;dashed=${+dash};`+
    port('exit',a,points[0])+port('entry',b,points.at(-1))
  const path=points.slice(1,-1).map(([x,y])=>`<mxPoint x="${x}" y="${y}"/>`).join('')
  const distances=points.slice(1).map(([x,y],j)=>Math.hypot(x-points[j][0],y-points[j][1]))
  let mid=distances.reduce((a,b)=>a+b,0)/2, [px,py]=points[0]
  for(const [j,length] of distances.entries()){
    const f=Math.min(mid/length,1)
    px+=(points[j+1][0]-points[j][0])*f
    py+=(points[j+1][1]-points[j][1])*f
    if((mid-=length)<=0)break
  }
  const offset=label?`<mxPoint x="${lx-px}" y="${ly-py}" as="offset"/>`:''
  xml.push(`<mxCell id="${a}-${b}" source="${a}" target="${b}" parent="1" edge="1" value="${esc(label)}" style="${style}"><mxGeometry relative="1" as="geometry">${path?'<Array as="points">'+path+'</Array>':''}${offset}</mxGeometry></mxCell>`)
  mer.push('  '+a+(dash?' -.->':' -->')+(label?'|"'+esc(label)+'"|':'')+' '+b)
}
for(const [type,[bg,border,fg]] of Object.entries(palette)){
  mer.push(`  classDef ${type} fill:${bg},stroke:${border},color:${fg}`)
  mer.push('  class '+[...boxes.values()].filter(v=>v.style===type).map(v=>v.id).join(',')+' '+type)
}
svg.push('</svg>')
xml.push('</root></mxGraphModel></diagram></mxfile>')
const markup=svg.join('\n')+'\n'
save('drawio',xml.join('\n')+'\n')
save('mmd',mer.join('\n')+'\n')
save('svg',markup)
await page.setContent(`<style>@page{size:${W}px ${H}px;margin:0}body{margin:0}svg{display:block}</style>`+markup.slice(markup.indexOf('<svg')))
const issues=await page.evaluate(()=>{
  const items=[...document.querySelectorAll('[data-node],[data-tag]')]
  const headings=[...document.querySelectorAll('svg > text')]
  const bugs=[]
  for(const [i,node] of items.entries()){
    const rect=node.firstElementChild.getBBox()
    for(const h of headings){
      const r=h.getBBox()
      if(rect.x<r.x+r.width&&rect.x+rect.width>r.x&&rect.y<r.y+r.height&&rect.y+rect.height>r.y)
        bugs.push('Heading touches '+node.id)
    }
    for(const t of node.querySelectorAll('text')){
      const box=t.getBBox()
      if(box.x < rect.x+4 || box.x+box.width>rect.x+rect.width-4)bugs.push('Too long '+t.textContent)
    }
    for(const b of items.slice(i+1)){
      const r=b.firstElementChild.getBBox()
      if(rect.x<r.x+r.width&&rect.x+rect.width>r.x&&rect.y<r.y+r.height&&rect.y+rect.height>r.y)
        bugs.push('Overlap '+node.id+' '+b.id)
    }
  }
  return bugs
})
save('png',await page.screenshot())
save('pdf',await page.pdf({preferCSSPageSize:true,printBackground:true,tagged:true}))
await page.evaluate(()=>{document.querySelector('svg').style.width='924px';document.querySelector('svg').style.height='1812px'})
save('proof.png',await page.screenshot({clip:{x:0,y:0,width:924,height:1812},scale:'css'}))
await browser.close()
console.log({nodes:boxes.size,decisions:[...boxes.values()].filter(v=>v.shape==='diamond').length,edges:edges.length,issues})
if(issues.length)process.exitCode=1
