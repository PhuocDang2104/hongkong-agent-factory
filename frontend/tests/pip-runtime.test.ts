import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import { probeGraph } from '../src/features/studio/assistant/pipProject'
import { block, evaluate, type Graph } from '../src/features/studio/pipeline'
import { procurementWorkflow } from '../src/features/studio/procurementWorkflows'
import { readRank } from '../src/features/studio/ranking'

// The cloud benchmark can pass JSONL from the public planner straight to the browser runtime.
type Sample = {case:string; graph?:Graph; passed:boolean}
const file = process.env.PIP_FACTORY_RESULTS
const samples: Sample[] = file
  ? readFileSync(file, 'utf8').trim().split('\n').map(s=>JSON.parse(s))
  : ['pulse','calls'].map((key,i)=>({
    case:key, graph:procurementWorkflow(i?'acb-calls':'acb-tenders')!, passed:true,
  }))

it('has the expected set of executable projects',()=>{
  const expected = file ? ['calls','parallel','pulse','recipe'] : ['calls','pulse']
  expect(samples.filter(s=>s.graph&&s.passed).map(s=>s.case).sort()).toEqual(expected)
})
for (const sample of samples) {
  if (!sample.graph) continue
  it('executes the reviewed '+sample.case+' DAG with Studio operators',()=>{
    const graph=structuredClone(sample.graph!)
    for (const n of graph.nodes) n.data={...block(n.data.skill,0,0).data,...n.data}
    probeGraph(graph)
    const posts=['X','LinkedIn','Facebook'].map((p,i)=>p+' | IT-10'+i+' | Pine | Good service | /tenders.html#post-'+(i+1))
    const calls=['SR-018 | Delivery | wav | I understand. I will check the problem.']
    const run=evaluate(graph,[],undefined,[],posts,calls)
    if(sample.case==='pulse'||sample.case==='calls'){
      expect(run.waiting).toBeUndefined()
      expect(run.lines).toHaveLength(1)
      expect(readRank(run.lines[0])?.name).toBe(sample.case==='pulse'?'Pine':'SR-018')
    }else{
      expect(run.waiting).toBeTruthy()
      expect(run.lines).toEqual([])
      const approved=evaluate(graph,[],undefined,[run.waiting!])
      expect(approved.lines.length).toBeGreaterThan(0)
      if(sample.case==='recipe'){
        expect(approved.lines.every(s=>!s.includes('#')&&s===s.toUpperCase())).toBe(true)
        expect(new Set(approved.lines).size).toBe(approved.lines.length)
      }
    }
  })
}
