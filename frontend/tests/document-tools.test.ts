import {afterEach, expect, it, vi} from 'vitest'
import {readFile} from '../src/features/studio/assistant/references'
import {accepted, readerProblem} from '../src/features/studio/documentTools'
import {inputKinds, inputWorkflow, needsInput} from '../src/features/studio/inputReport'
import {evaluate} from '../src/features/studio/pipeline'
import {request} from '../src/features/studio/recorder/flow'

vi.mock('../src/features/studio/recorder/flow',()=>({request:vi.fn()}))
const file=(name:string)=>({name,size:5,arrayBuffer:async()=>new TextEncoder().encode('%PDF-').buffer}) as File
const signal=new AbortController().signal

afterEach(()=>{vi.unstubAllGlobals();vi.clearAllMocks()})

it('sends PDF text to manual review without calling a remote tool by default',async()=>{
  vi.mocked(request).mockResolvedValueOnce({text:'A | B',clipped:false})
  expect(await readFile(file('sample.pdf'),signal)).toEqual({name:'sample.pdf',text:'A | B',clipped:false})
  expect(request).toHaveBeenCalledWith('learn/attachment',{name:'sample.pdf',data:btoa('%PDF-')},signal)
})

it('asks for the specific file each time and keeps its name out of provider requests',async()=>{
  const confirm=vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true)
  vi.stubGlobal('window',{confirm})
  await expect(readFile(file('first.pdf'),signal,'general')).rejects.toThrow('cancel')
  expect(request).not.toHaveBeenCalled()
  vi.mocked(request).mockResolvedValueOnce({text:'ABC',clipped:false})
  await readFile(file('second.pdf'),signal,'general')
  expect(confirm).toHaveBeenCalledTimes(2)
  expect(confirm.mock.calls[1][0]).toContain('second.pdf')
  expect(request).toHaveBeenCalledWith('learn/document',{
    tool:'scnet.general',extension:'pdf',confirmed:true,data:btoa('%PDF-'),
  },signal)
})

it('requires a new confirmation for each conversion target',async()=>{
  const confirm=vi.fn().mockReturnValue(false)
  vi.stubGlobal('window',{confirm})
  await expect(readFile(file('draft.png'),signal,'word')).rejects.toThrow('cancel')
  await expect(readFile(file('draft.png'),signal,'slides')).rejects.toThrow('cancel')
  expect(confirm.mock.calls[0][0]).toContain('Word')
  expect(confirm.mock.calls[1][0]).toContain('PowerPoint')
  expect(request).not.toHaveBeenCalled()
})

it('restricts conversion targets and never switches providers after a failure',async()=>{
  expect(accepted('slides','documentInput')).toBe('')
  expect(accepted('parse','documentInput')).toContain('.docx')
  expect(accepted('vision','imageInput')).not.toContain('.pdf')
  await expect(readFile(file('paper.pdf'),signal,'slides')).rejects.toThrow('document-format')
  vi.stubGlobal('window',{confirm:()=>true})
  vi.mocked(request).mockRejectedValueOnce(Error('502'))
  await expect(readFile(file('paper.pdf'),signal,'word')).rejects.toThrow('502')
  expect(request).toHaveBeenCalledTimes(1)
  expect(request).toHaveBeenCalledWith('learn/document',expect.objectContaining({
    target:'docx',tool:'scnet.convert',confirmed:true,
  }),signal)
  expect(readerProblem('504',(_vi,en)=>en)).toContain('Timed out')
})

it('admits only a reviewed document path with the configured approval boundary',()=>{
  const graph=inputWorkflow(['documentInput','hitl'])
  expect(needsInput(['documentInput'])).toBe(true)
  expect(inputKinds(graph)).toEqual(['documentInput'])
  expect(evaluate(graph,['reviewed']).waiting).toBe('hitl')
  expect(()=>inputKinds({...graph,edges:graph.edges.slice(1)})).toThrow()
  expect(inputKinds(inputWorkflow(['imageInput','textInput','documentInput']))).toEqual(
    ['imageInput','textInput','documentInput'])
})
