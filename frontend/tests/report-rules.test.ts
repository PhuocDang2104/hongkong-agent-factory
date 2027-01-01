import {expect,it} from 'vitest'
import {configureReport,inputKinds,inputWorkflow,reportRules,ruleText,type ReportRule} from '../src/features/studio/inputReport'

it('applies rules to the report without rewiring approval or mutating the previous graph',()=>{
  const graph=inputWorkflow(['textInput','imageInput','tableReport','hitl'])
  const rules:ReportRule[]=[{field:'Units',kind:'number',op:'ge',value:'150',days:0,flag:''}]
  const change=configureReport(graph,rules,false)
  expect(reportRules(graph)).toEqual([])
  expect(reportRules(JSON.parse(JSON.stringify(change.after.graph)))).toEqual(rules)
  expect(change.after.graph.edges).toEqual(graph.edges)
  expect(inputKinds(change.after.graph)).toEqual(['imageInput','textInput'])
  expect(change.text).toContain('Units ≥ 150')
  expect(ruleText({...rules[0],flag:'Large'},true)).toContain('Đánh dấu')
  expect(reportRules(configureReport(change.after.graph,[],true).after.graph)).toEqual([])
  expect(()=>configureReport({...graph,edges:[]},rules,false)).toThrow()
})
