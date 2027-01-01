import { ArrowUpRight, Download } from 'lucide-react'
import type { SheetOutput } from './assistant/tableProject'
import { employeeSession } from './employee'
import { useLanguage } from './language'
import { registerCsv, type Register } from './manualRegister'
import type { Desk } from './operations'

export function RegisterLink({desk}:{desk:Desk}) {
  const {t}=useLanguage()
  const profile=employeeSession()
  const query=new URLSearchParams({tool:desk.id, version:String(desk.version)})
  if (profile) query.set('profile',profile)
  return <a className="agent-schedule" href={'?'+query} target="_blank" rel="noopener noreferrer">
    {t('Mở sổ nhập liệu','Open register')}<ArrowUpRight aria-hidden="true"/>
  </a>
}

export function RegisterInfo({program}:{program:Register}) {
  const {t}=useLanguage()
  return <>
    <p>{program.fields.map(f=>f.name).join(' · ')}</p>
    {program.rules.map(r=><p key={r.id}>
      <strong>{program.predicate===r.id?t('Lọc','Filter'):r.id}</strong> · {r.left} {r.op} {r.right}
    </p>)}
    <p>{t('Chạy thủ công, tối đa 500 dòng. Dòng thiếu số liệu được tách riêng.',
      'Run manually with up to 500 entries. Rows with missing operands appear separately.')}</p>
  </>
}

export function RegisterDownload({sheet}:{sheet:SheetOutput}) {
  const {t}=useLanguage()
  function download() {
    const link=document.createElement('a')
    const url=URL.createObjectURL(new Blob([registerCsv(sheet)],{type:'text/csv;charset=utf-8'}))
    link.href=url
    link.download='register-results.csv'
    link.click()
    setTimeout(()=>URL.revokeObjectURL(url),5000)
  }
  return <button type="button" aria-label={t('Tải kết quả CSV','Download results CSV')} onClick={download}>
    <Download/>CSV
  </button>
}
