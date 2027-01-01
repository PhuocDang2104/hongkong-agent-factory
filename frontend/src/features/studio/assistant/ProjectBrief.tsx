import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ArrowRight, MousePointer2} from 'lucide-react'
import {employeeSession} from '../employee'
import {recorderEnabled,recorderWorkspaceEnabled} from '../deployment'
import {useLanguage} from '../language'
import {workspace} from './agents'
import { nameOf } from '../recorder/learn/contracts'
import { columnName, displayCell } from './tableFormat'
import {briefLimit,type Discovery} from './queryProject'
import { SkillReview } from './SkillReview'
import { Decisions, type Assessment } from './Intake'
import {ExecutionSteps} from './ExecutionAgent'
import './project-brief.css'
import './table-result.css'

export function ProjectBrief({discovery,disabled,reply,send,reject,changedFiles,assessment,audio,goal}:{
  changedFiles?:boolean;goal?:string
  assessment?:Assessment;audio?:ReactNode
  discovery:Discovery;disabled:boolean;reply:(text:string)=>void;send:(text:string)=>void;reject:()=>void
}){
  const {t,language}=useLanguage()
  const [text,write]=useState(discovery.brief)
  const editor=useRef<HTMLTextAreaElement>(null)
  const ready=discovery.stage==='ready'
  // Keep the action buttons with the focused brief when a narrow layout wraps them.
  useEffect(()=>{
    const card=editor.current?.closest<HTMLElement>('.pa-brief')
    const feed=card?.closest<HTMLElement>('.pip-chat-feed')
    if(!card||!feed||typeof ResizeObserver==='undefined')return
    const observer=new ResizeObserver(()=>{
      if(card.contains(document.activeElement)&&card.offsetHeight<=feed.clientHeight){
        card.scrollIntoView({block:'nearest',inline:'nearest'})
      }
    })
    observer.observe(feed)
    observer.observe(card)
    return ()=>observer.disconnect()
  },[ready])
  const handoff=assessment?.recorder
  const conflict=assessment?.conflict
  const recordLink=handoff==='screen'?'/?view=recorder&lang=':'/?view=recorder&tool=browser&lang='
  const recordLabel=handoff==='direct'?t('Thao tác trực tiếp trên web','Use browser directly')
    :handoff==='review'?t('Kiểm tra agent trình duyệt đã lưu','Review saved browser agents')
    :handoff==='record'?t('Ghi thao tác trên biểu mẫu','Record form actions')
    :handoff==='setup'?t('Kết nối tiện ích Skill Recorder','Connect Skill Recorder extension')
    :t('Dạy bằng Skill Recorder','Teach with Skill Recorder')
  const review=discovery.review
  const revised=!!changedFiles||text.trim()!==discovery.brief||!discovery.ticket||discovery.language!==language
  return <section className="pa-brief" data-ready={ready} aria-label={t('Cách tạo agent','Ways to build')}>
    {ready ? <>
      <label>
        <strong>{t('Yêu cầu của agent','Agent brief')}</strong>
        <textarea aria-label={t('Yêu cầu của agent','Agent brief')} maxLength={briefLimit}
          ref={editor} defaultValue={discovery.brief} disabled={disabled} rows={Math.min(10,Math.max(3,Math.ceil(text.length/68)+1))}
          onChange={e=>write(e.target.value)}/>
      </label>
      {discovery.execution&&!revised&&<ExecutionSteps plan={discovery.execution}/>}
      {review?.generated&&!revised&&<SkillReview skill={review.generated}/>}
      {review&&!revised&&<div className="pip-plan">
        {review.reused&&<span>{t('Dùng lại kỹ năng','Reusing skill')} · {review.reused}</span>}
        <strong>{t('Factory đã kiểm thử','Tested by Factory')} · {review.approval.design.title}</strong>
        <span>{review.total} {t('dòng nguồn','source rows')} · {review.count} {t('kết quả','results')} · {review.exceptions} {t('dòng thiếu dữ liệu','incomplete rows')}</span>
        {review.example.length>0&&<div className="pip-plan-scroll"><table><thead><tr>
          {review.columns.map(c=><th key={c}>{columnName(c,review.approval.design.source,language==='vi')}</th>)}</tr></thead><tbody>
          {review.example.map((r,i)=><tr key={i}>{review.columns.map(c=><td key={c}>
            {displayCell(c,r[c],language==='vi')}</td>)}</tr>)}
        </tbody></table></div>}
        <details><summary>{t('Xem các bước xử lý','Review execution steps')}</summary>
          <code>{review.approval.design.business} · {review.approval.design.source}</code>
          {review.approval.design.required.length>0&&<div>{t('Tách riêng dòng thiếu','Separate missing')} · {review.approval.design.required.join(', ')}. {t('Đã thử cả giá trị trống và số 0.','Tested missing values and zero.')}</div>}
          {review.approval.design.steps.map((s,i)=><div key={i}>{s.skill==='derive'?(review.generated?.contract.name??review.reused??'Python')+' → '+s.args[0]:nameOf(t,s.skill)+' · '+s.args.join(' ')}</div>)}
        </details>
      </div>}
      <p>{!discovery.ticket?t('Bản xem trước không còn hiệu lực. Kiểm tra lại yêu cầu rồi duyệt bản mới trước khi tạo agent.',
        'This preview is no longer valid. Recheck the brief and approve the new preview before creating the agent.'):
        discovery.execution?t('Lưu quy trình cho hồ sơ này. Mỗi lượt chạy sẽ đọc dữ liệu mới.',
        'Save this workflow for your profile. Each run reads fresh data.'):employeeSession()
        ?t('Tài khoản demo dùng chung yêu cầu này và tin nhắn sau khi tạo agent.',
           'This demo account shares the brief and messages sent after creation.')
        :review?t('Sửa yêu cầu ở trên để kiểm thử lại trước khi tạo agent.','Edit the brief above to test changes before creating the agent.')
           :t('Bạn có thể tiếp tục chỉnh cùng Pip trên Canvas.','Keep working with Pip on Canvas.')}</p>
    </> : <div className="pa-answers">
      {handoff&&handoff!=='blocked'&&!disabled&&recorderEnabled&&<a href={recordLink+language} target="_blank" rel="noopener noreferrer"
        onClick={e=>{
          if(!goal||handoff!=='direct'||!window.BroadcastChannel)return
          // Transfer one editable instruction, never the conversation or files, outside the URL.
          const id=crypto.randomUUID()
          const channel=new BroadcastChannel('atoms.direct.'+id)
          channel.onmessage=event=>{
            if(event.data==='ready'){channel.postMessage({goal});channel.close()}
          }
          window.setTimeout(()=>channel.close(),60000)
          e.currentTarget.href=recordLink+language+'&task='+id
        }}>
        <span>{recordLabel}</span><MousePointer2 aria-hidden="true"/>
      </a>}
      {goal&&recorderEnabled&&(handoff==='setup'||handoff==='record')&&
        <button disabled={disabled} type="button" onClick={()=>reply(goal)}>
          <span>{handoff==='setup'?t('Đã kết nối, kiểm tra lại','Connected, check again'):
            t('Đã chia sẻ kỹ năng, kiểm tra lại','Skill shared, check again')}</span><ArrowRight aria-hidden="true"/>
        </button>}
      {conflict&&changedFiles&&<p role="status">
        {t('Tệp đã thay đổi. Gửi lại yêu cầu để đối chiếu với tệp mới.',
           'Files changed. Resend your request to compare the new sources.')}
      </p>}
      {discovery.choices.map(choice=>{
        const evidence=conflict?.options.find(option=>option.label===choice)
        return <button key={choice} disabled={disabled||!!(conflict&&changedFiles)} type="button" onClick={()=>reply(choice)}>
          <span>{choice}
            {evidence&&<small>{evidence.source==='file'?t('Tệp','File'):t('Tin nhắn','Chat')} · “{evidence.quote}”</small>}
          </span><ArrowRight aria-hidden="true"/>
        </button>
      })}
    </div>}
    <div className={ready?'pa-methods':'pa-answer-tools'}>
      {!ready&&assessment&&<Decisions review={assessment}/>}
      {ready&&<button className="pa-continue" disabled={disabled||!text.trim()||text.length>briefLimit}
        type="button" onClick={()=>{
          const value=editor.current?.value
          if(value?.trim()){if(revised)reply(value);else send(value)}
        }}>{!discovery.ticket?t('Kiểm tra lại yêu cầu','Recheck brief'):revised?t('Kiểm thử lại','Test changes'):discovery.execution?t('Lưu agent','Save agent'):review?.generated?t('Duyệt kỹ năng và tạo agent','Approve skill and create agent'):review?t('Duyệt và tạo agent','Approve and create agent'):t('Tạo agent','Create agent')}<ArrowRight aria-hidden="true"/></button>}
      {review?.generated&&!revised&&<button className="skill-reject" type="button" disabled={disabled} onClick={reject}>
        {t('Từ chối','Reject')}</button>}
      {!disabled&&!conflict&&!assessment?.recorder&&recorderEnabled&&<a href={recorderWorkspaceEnabled?workspace(language,'teach'):'/?view=recorder&lang='+language}><MousePointer2 aria-hidden="true"/>
        {t('Dạy bằng thao tác','Teach by doing')}</a>}
      {!ready&&audio}
    </div>
  </section>
}
