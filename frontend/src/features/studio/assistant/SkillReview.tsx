import { useLanguage } from '../language'
import type { GeneratedSkill } from './queryProject'
import './skill-review.css'

export function SkillReview({skill}:{skill:GeneratedSkill}){
  const {t}=useLanguage()
  const c=skill.contract
  return <section className="skill-review" aria-label={t('Duyệt kỹ năng mới','Review new skill')}>
    <header><span>{t('Kỹ năng thực thi mới','New execution skill')}</span>
      <span>{skill.actual.length}/{c.examples.length} {t('ca đạt','tests passed')}</span></header>
    <strong>{c.name}</strong>
    <p>{c.purpose}</p>
    <code>{c.inputs.join(', ')} → {c.output} · {c.kind}</code>
    <details>
      <summary>{t('Mã Python và kết quả thử','Python code and test results')}</summary>
      <pre dir="ltr">{skill.code}</pre>
      <div className="pip-plan-scroll"><table>
        <thead><tr>{c.inputs.map(x=><th key={x}>{x}</th>)}
          <th>{t('Mong đợi','Expected')}</th><th>{t('Kết quả','Actual')}</th></tr></thead>
        <tbody>{c.examples.map((test,i)=><tr key={i}>
          {test.inputs.map((value,j)=><td key={j}>{value}</td>)}
          <td>{test.expected}</td><td>{skill.actual[i]}</td>
        </tr>)}</tbody>
      </table></div>
      {skill.failures.map((failure,i)=><p key={i}>{t('Đã sửa lần','Repair')} {i+1} · {failure}</p>)}
      <small>Python · {skill.hash.slice(0,12)} · {t('Không có mạng','No network')}</small>
    </details>
    <p>{t('Duyệt để lưu và dùng lại trong phiên này. Bản chờ duyệt hết hạn sau 30 phút.',
      'Approve to save and reuse in this session. This review expires after 30 minutes.')}</p>
  </section>
}
