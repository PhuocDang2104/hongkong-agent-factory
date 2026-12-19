import { useEffect, useState } from 'react'
import { Redo2, Undo2, Plus, Trash2, PanelRight, Box } from 'lucide-react'
import {
  api,
  job,
  ApiError,
  type Graph,
  type Workflow,
  type Proposal,
  type Trial,
  type Schema,
} from '@/shared/api/client'
import { useText, useLabel } from '@/shared/i18n'
import { Icon, Notice } from '@/shared/ui'
import { useApp } from '../providers'
import { ChatWindow, ProposalDiff } from '@/features/chat'
import { NodePalette, WorkflowEditor, insert, remove } from '@/features/builder'
import { useKeyboard } from '@/shared/accessibility/focus'
const blank: Graph = { nodes: [], edges: [] }
export function BuilderPage({ id, preview, clear }: { id: string; preview?: Proposal; clear: () => void }) {
  const { user, go } = useApp(),
    t = useText(),
    label = useLabel()
  const [flow, set] = useState<Workflow>(),
    [graph, edit] = useState<Graph>(blank),
    [layout, position] = useState<Workflow['layout']>({})
  const [all, options] = useState<{ id: string; name: string }[]>([]),
    [versions, history] = useState<Workflow[]>([])
  const [selected, select] = useState(''),
    [past, undo] = useState<Graph[]>([]),
    [future, redo] = useState<Graph[]>([]),
    [proposal, propose] = useState(preview)
  const [error, fail] = useState(''),
    [busy, lock] = useState(false),
    [drawer, pane] = useState(''),
    [tested, report] = useState<Trial>()
  const [name, rename] = useState('Import follow-up')
  const writable = user.role === 'maker'
  const item = graph.nodes.find((n) => n.id === selected)
  const ds = graph.nodes.find((n) => n.kind === 'source')?.config.dataset
  const dirty = JSON.stringify(flow?.graph ?? blank) !== JSON.stringify(graph)
  const prefix = '/workflows/' + id
  useKeyboard(() => pane(''))
  async function attempt(fn: () => Promise<void>) {
    if (busy) return
    lock(true)
    fail('')
    try {
      await fn()
    } catch (e) {
      if (e instanceof ApiError && e.node) select(e.node)
      fail(
        e instanceof ApiError && e.status === 412
          ? t('Version conflict. Reload before applying changes.', '版本衝突，請重新載入。')
          : String(e),
      )
    } finally {
      lock(false)
    }
  }
  async function load() {
    const f = await api<Workflow>(prefix)
    set(f)
    edit(f.graph)
    position(f.layout)
    history(await api<Workflow[]>(prefix + '/versions'))
    report(f.report?.report)
  }
  function create(template_id?: Schema['Create']['template_id'], g?: Graph) {
    return attempt(async () => {
      const source = template_id ?? g?.nodes.find((n) => n.kind === 'source')?.config.dataset
      const suggested = source === 'invoices' ? t('Overdue invoices', '逾期發票')
        : source === 'loans' ? t('Loan files', '貸款文件') : name
      const result = await api<{ id: string }>('/workflows', {
        name: name === 'Import follow-up' ? suggested : name, template_id, graph: g,
      })
      clear()
      go('/builder/' + result.id)
    })
  }
  useEffect(() => {
    api<typeof all>('/workflows')
      .then(options)
      .catch((e) => fail(String(e)))
    if (id === 'trade_hk' && writable) void create('trade_hk')
    else if (id !== 'new' && id !== 'trade_hk') void attempt(load)
  }, [id])
  function update(g: Graph) {
    undo([...past, graph])
    redo([])
    edit(g)
    report(undefined)
  }
  function add(kind: string) {
    if (!writable || !kind || proposal) return
    const next = insert(graph, kind === 'brief' ? 'draft' : selected || graph.nodes.at(-1)?.id || '', kind)
    if (next === graph) {
      if (graph.nodes.some((n) => n.id === kind)) select(kind)
      else fail(t('Add the required previous block first.', '請先加入上一個必要區塊。'))
      return
    }
    update(next)
    select(kind)
    pane('')
  }
  function config(data: Record<string, unknown>) {
    update({ ...graph, nodes: graph.nodes.map((n) => (n.id === selected ? { ...n, config: data } : n)) })
  }
  async function save(g = graph) {
    if (!flow) return
    await api(prefix + '/draft', { base_version: flow.version, graph: g, layout }, 'PUT', flow.version)
    await load()
  }
  function apply() {
    if (!proposal?.graph) return
    const g = proposal.graph
    if (!flow) {
      void create(undefined, g)
      return
    }
    void attempt(async () => {
      await save(g)
      propose(undefined)
      clear()
      pane('')
    })
  }
  function present(p: Proposal) {
    if (
      flow &&
      p.graph?.nodes.some((n) => n.kind === 'brief') &&
      graph.nodes.some((n) => n.kind === 'draft')
    ) {
      p = { ...p, graph: insert(graph, 'draft', 'brief'), diff: ['brief'] }
    }
    propose(p)
    pane('right')
  }
  const enabled = writable && !proposal && !busy
  const current = flow?.deployment && flow.status === 'Active'
  return (
    <div className="layout builder">
      <aside className={'left ' + (drawer === 'left' ? 'reveal' : '')}>
        <NodePalette add={add} />
      </aside>
      <main className="builder-main">
        <div className="toolbar wrap">
          <span className="compact-only">
            <Icon label="Blocks" onClick={() => pane(drawer ? '' : 'left')}>
              <Box />
            </Icon>
          </span>
          <select
            aria-label="Workflow"
            value={flow?.workflow_id ?? 'new'}
            onChange={(e) => go('/builder/' + e.target.value)}
          >
            <option value="new">{t('New workflow', '新流程')}</option>
            {all.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          {flow && (
            <code>
              v{flow.version} · {flow.status}
            </code>
          )}
          <span className="spacer" />
          <Icon
            label={t('Undo', '還原')}
            disabled={!past.length || !enabled}
            onClick={() => {
              redo([graph, ...future])
              edit(past.at(-1)!)
              undo(past.slice(0, -1))
            }}
          >
            <Undo2 />
          </Icon>
          <Icon
            label={t('Redo', '重做')}
            disabled={!future.length || !enabled}
            onClick={() => {
              undo([...past, graph])
              edit(future[0])
              redo(future.slice(1))
            }}
          >
            <Redo2 />
          </Icon>
          <button className="outline" disabled={!enabled || !flow} onClick={() => attempt(() => save())}>
            {t('Save', '儲存')}
          </button>
          <button
            className="outline"
            disabled={!enabled || !flow || dirty}
            onClick={() =>
              attempt(async () => {
                const res = await job<Trial>(prefix + '/tests', {})
                report(res)
                await load()
                pane('right')
              })
            }
          >
            {t('Test run', '測試')}
          </button>
          {current ? (
            <button
              disabled={!enabled || dirty || !flow}
              className="primary"
              onClick={() =>
                attempt(async () => {
                  const res = await api<{ run_id: string }>('/runs', {
                    deployment_id: flow?.deployment?.id,
                    dataset_id: ds,
                  })
                  go('/runs/' + res.run_id)
                })
              }
            >
              {t('Run now', '立即執行')}
            </button>
          ) : (
            <button
              className="primary"
              disabled={!enabled || dirty || !flow?.report?.passed}
              onClick={() =>
                attempt(async () => {
                  await api(prefix + '/deploy', { version: flow?.version, digest: flow?.digest })
                  await load()
                })
              }
            >
              {t('Deploy workflow', '啟用流程')}
            </button>
          )}
          <button className="builder-chat" onClick={() => pane('right')}>
            <PanelRight />
            {t('Assistant', '助理')}
          </button>
        </div>
        {error && <Notice error={error} retry={() => attempt(load)} />}
        {!flow && !proposal ? (
          <div className="empty scroll">
            <h2>{t('Create a workflow', '建立工作流程')}</h2>
            <p>
              {t(
                'Choose a sample dataset or describe a task in Assistant.',
                '選擇示例資料集或向助理描述工作。',
              )}
            </p>
            <input aria-label="Workflow name" value={name} onChange={(e) => rename(e.target.value)} />
            {(['trade_hk', 'loans', 'invoices', null] as const).map((v, i) => (
              <button
                className={i === 0 ? 'primary' : 'outline'}
                key={i}
                disabled={!enabled || !name}
                onClick={() => create(v)}
              >
                {t(
                  ['Import invoices', 'Loan files', 'Overdue invoices', 'Blank draft'][i],
                  ['進口發票', '貸款文件', '逾期發票', '空白草稿'][i],
                )}
              </button>
            ))}
            {!writable && <small>{t('Only makers can edit workflows.', '只有建立者可編輯流程。')}</small>}
          </div>
        ) : (
          <WorkflowEditor
            key={graph.nodes.length + String(!!proposal)}
            graph={proposal?.graph ?? graph}
            layout={layout}
            selected={selected}
            select={select}
            move={(id, p) => position({ ...layout, [id]: p })}
            add={add}
            preview={!!proposal}
          />
        )}
        <div className="bar row wrap">
          <small>{t('Business days', '工作天')} · 09:00 HKT</small>
          {item && (
            <>
              <b>{label(item.kind)}</b>
              {item.kind === 'source' && (
                <select
                  aria-label="Dataset"
                  value={String(ds)}
                  onChange={(e) => config({ dataset: e.target.value })}
                >
                  <option value="trade_hk">{t('Import invoices', '進口發票')}</option>
                  <option value="loans">{t('Loan files', '貸款文件')}</option>
                  <option value="invoices">{t('Overdue invoices', '逾期發票')}</option>
                </select>
              )}
              {item.kind === 'overdue' && (
                <label>
                  &gt;{' '}
                  <input
                    type="number"
                    aria-label="Days"
                    min="0"
                    max="365"
                    value={Number(item.config.days)}
                    onChange={(e) => config({ days: Number(e.target.value) })}
                  />
                </label>
              )}
              {item.kind === 'verify' &&
                (ds === 'loans' ? ['application', 'statement'] : ['invoice', 'transport']).map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={(item.config.required as string[]).includes(k)}
                      onChange={(e) =>
                        config({
                          required: e.target.checked
                            ? [...(item.config.required as string[]), k]
                            : (item.config.required as string[]).filter((v) => v !== k),
                        })
                      }
                    />
                    {label(k)}
                  </label>
                ))}
              {item.kind === 'draft' && (
                <button className="outline" onClick={() => add('brief')}>
                  <Plus />
                  {t('Add after · Case brief', '後面加入摘要')}
                </button>
              )}
              <Icon
                label={t('Delete', '刪除')}
                disabled={!enabled}
                onClick={() => {
                  update(remove(graph, item.id))
                  select('')
                }}
              >
                <Trash2 />
              </Icon>
            </>
          )}
          {flow && (
            <>
              <button
                onClick={() =>
                  attempt(async () => go('/builder/' + (await api<{ id: string }>(prefix + '/copy', {})).id))
                }
              >
                {t('Copy', '複製')}
              </button>
              {flow.deployment && (
                <button
                  onClick={() =>
                    attempt(async () => {
                      await api(prefix + '/pause', {})
                      await load()
                    })
                  }
                >
                  {t('Pause', '暫停')}
                </button>
              )}
              {versions
                .filter((v) => v.version < flow.version && v.status === 'Paused')
                .map((v) => (
                  <button
                    key={v.version}
                    onClick={() =>
                      attempt(async () => {
                        await api(prefix + '/rollback', { version: v.version, digest: v.digest })
                        await load()
                      })
                    }
                  >
                    {t('Restore', '還原')} v{v.version}
                  </button>
                ))}
            </>
          )}
        </div>
      </main>
      <aside className={'right ' + (drawer === 'right' ? 'reveal' : '')}>
        {proposal ? (
          <ProposalDiff
            value={proposal}
            apply={apply}
            discard={() => {
              clear()
              propose(undefined)
              pane('')
            }}
          />
        ) : tested ? (
          <div className="scroll pad">
            <h2>{t('Test on copies', '副本測試')}</h2>
            {tested.cases.map((c) => (
              <section key={c.case_ref}>
                <code>{c.case_ref}</code>
                <p>
                  {t('Expected', '預期')} · {label(c.expected)}
                  <br />
                  {t('Actual', '實際')} · {label(c.actual)}
                </p>
                {!!c.missing.length && <p>{t('Missing', '欠缺')} · {c.missing.map(label).join(', ')}</p>}
                <small>
                  {t('Skipped', '跳過')} · {c.skipped.map(label).join(', ')}
                </small>
              </section>
            ))}
            <button
              className="outline"
              onClick={() => {
                report(undefined)
                pane('')
              }}
            >
              {t('Back', '返回')}
            </button>
          </div>
        ) : (
          <div className="panel">
            <ChatWindow
              scope="team"
              cases={[]}
              change={() => pane('')}
              open={() => pane('')}
              queue={() => pane('')}
              close={() => pane('')}
              live={writable}
              proposal={present}
            />
          </div>
        )}
      </aside>
    </div>
  )
}
