import {useRef,useState} from 'react'
import {ArrowRight, CornerDownRight, MousePointer2} from 'lucide-react'
import {employeeSession} from '../employee'
import {recorderEnabled,recorderWorkspaceEnabled} from '../deployment'
import {useLanguage} from '../language'
import {workspace} from './agents'
import type {Discovery} from './queryProject'
import './project-brief.css'

export function ProjectBrief({discovery,disabled,reply,send}:{
  discovery:Discovery;disabled:boolean;reply:(text:string)=>void;send:(text:string)=>void
}){
  const {t,language}=useLanguage()
  const [text,write]=useState(discovery.brief)
  const editor=useRef<HTMLTextAreaElement>(null)
  const ready=discovery.stage==='ready'
  return <section className="pa-brief" data-ready={ready} aria-label={t('Cách tạo agent','Ways to build')}>
    {ready ? <>
      <label>
        <strong>{t('Yêu cầu gửi Query','Brief for Query')}</strong>
        <textarea aria-label={t('Yêu cầu gửi Query','Brief for Query')} maxLength={700}
          ref={editor} defaultValue={discovery.brief} disabled={disabled} rows={Math.min(10,Math.max(3,Math.ceil(text.length/68)+1))}
          onChange={e=>write(e.target.value)}/>
      </label>
      <p>{employeeSession()
        ?t('Chỉ nội dung trên được gửi vào một dự án mới. Tài khoản demo dùng chung lịch sử Query.',
           'Only this brief goes into a new project. Query history is shared on this demo account.')
        :t('Query sẽ mở dự án mới trên trình duyệt này. Bạn xem lại trước khi tạo agent.',
           'Query opens a new project in this browser. Review the plan before building.')}</p>
    </> : <div className="pa-answers">
      {discovery.choices.map(choice=><button key={choice} disabled={disabled} type="button" onClick={()=>reply(choice)}>
        <CornerDownRight aria-hidden="true"/>{choice}
      </button>)}
    </div>}
    <div className="pa-methods">
      {ready&&<button className="pa-continue" disabled={disabled||!text.trim()||text.length>700}
        type="button" onClick={()=>{const value=editor.current?.value;if(value?.trim())send(value)}}>{t('Gửi sang Query','Send to Query')}<ArrowRight aria-hidden="true"/></button>}
      {!disabled&&recorderEnabled&&<a href={recorderWorkspaceEnabled?workspace(language,'teach'):'/?view=recorder&lang='+language}><MousePointer2 aria-hidden="true"/>
        {t('Dạy bằng thao tác','Teach by doing')}</a>}
    </div>
  </section>
}
