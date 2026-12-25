import { lazy, Suspense, useState } from 'react'
import { FileCheck2, MessageSquareText, X } from 'lucide-react'
import { symbol } from './Brand'
import { Pip } from './recorder/workspace/Pip'
import { paQueryEnabled } from './deployment'
import { Glyph, glyphName } from './SkillShelf'
import { libraryName } from './skillCatalog'
import { sessionTitle } from './presets'
import { useLanguage } from './language'
import type { Workshop } from './useWorkshop'
import { WorkflowLayout, type WorkflowBack } from './WorkflowLayout'

const RecordingCanvas=lazy(()=>import('./recorder/learn/RecordingProject').then(m=>({default:m.RecordingCanvas})))

type Props = {
  work: Workshop
  back: WorkflowBack
  openSkills: () => void
  openQuery?: () => void
}

export function CanvasStart({ work, back, openSkills, openQuery }: Props) {
  const { vi, t } = useLanguage()
  const [scale, zoom] = useState(100)
  const { run } = work
  if(work.recording)return <Suspense><RecordingCanvas project={work.recording} back={back} openQuery={openQuery}/></Suspense>
  const choices = run.session.skills ?? []
  const archived = !!run.revision && run.session.deskSince === undefined
  const title = archived ? sessionTitle(run.session, vi) : t('Tạo agent', 'Build an agent')
  const spacing = 22 * scale / 100
  return (
    <WorkflowLayout
      toolbar={{
        back,
        status: archived ? t('Đã lưu trữ', 'Archived') : t('Agent mới', 'New agent'),
        addSkill: archived || work.pipBuild ? undefined : openSkills,
        openQuery,
      }}
      controls={{
        nodes: 0,
        edges: 0,
        zoomOut: scale > 60 ? () => zoom(scale - 10) : undefined,
        zoomIn: scale < 160 ? () => zoom(scale + 10) : undefined,
        fit: () => zoom(100),
      }}
      canvas={
        <div className="flow-empty" style={{ backgroundSize: spacing + 'px ' + spacing + 'px' }}>
          {work.pipBuild ? <div className="pip-building">
            <Pip motion={work.pipBuild.error?'idle':'working'}/>
            <h2>{work.pipBuild.error?t('Cần xem lại yêu cầu','Review your brief'):t('Đang dựng workflow…','Building your workflow…')}</h2>
            {openQuery&&<button className="primary" onClick={openQuery}>{t('Mở Pip','Open Pip')}</button>}
          </div> : <div className="empty-tool" style={{ zoom: scale / 100 }}>
            <div className="workflow-preview" aria-hidden="true">
              <MessageSquareText /><img src={symbol} width="64" height="64" alt="" /><FileCheck2 />
            </div>
            <h2>{title}</h2>
            <p>
              {archived
                ? t('Khôi phục agent để mở lại workflow.', 'Restore this agent to open its workflow.')
                : t('Mô tả công việc hoặc chọn Thêm kỹ năng để bắt đầu.', 'Describe a task or select Add skill to get started.')}
            </p>
            {archived ? (
              <button className="primary" onClick={() => work.restoreDesk(run.session.id)}>
                {t('Khôi phục agent', 'Restore agent')}
              </button>
            ) : (
              <>
                {openQuery && <button className="primary" onClick={openQuery}>{paQueryEnabled?t('Mở Pip','Open Pip'):t('Mở Query', 'Open Query')}</button>}
                {choices.length > 0 && (
                  <div className="skill-plan">
                    {choices.map((choice, i) => (
                      <button key={i} title={t('Bỏ khỏi quy trình', 'Remove from build')} onClick={() => work.selectSkill(choice)}>
                        <Glyph skill={glyphName(choice)} />{libraryName(choice, vi)} <X />
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>}
        </div>
      }
    />
  )
}
