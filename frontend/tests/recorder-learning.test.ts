import { expect, it, vi } from 'vitest'
import { mismatchedThreshold } from '../src/features/studio/recorder/learn/liveChecks'
import { VoiceLink, type VoiceEvent } from '../src/features/studio/recorder/learn/voiceLink'
import { changed, shareable } from '../src/features/studio/recorder/learn/screenSampler'
import { frameScanner, keyframes, snapshot } from '../src/features/studio/recorder/learn/media'
import { guidance } from '../src/features/studio/recorder/learn/workbook'
import { remember,patterns,type Episode,type Journal } from '../src/features/studio/recorder/learn/journal'
import { compareNoteNumbers, describe } from '../src/features/studio/recorder/learn/contracts'
import { captionText, sheetContext } from '../src/features/studio/recorder/learn/useDialogue'

const en=(_:string,english:string)=>english

it('never falls back to unmasked frames on scan failure and resets after a manual demo',async()=>{
  const video={videoWidth:640,videoHeight:360,currentTime:1} as HTMLVideoElement
  const canvas={getContext:()=>({drawImage:vi.fn()}),toDataURL:vi.fn(()=>'data:image/jpeg;base64,dGVzdA==')}
  vi.stubGlobal('document',{createElement:()=>canvas})
  const controller=new AbortController()
  try{
    const automatic=frameScanner('automatic')
    if(automatic==='manual-demo')throw Error('Expected a privacy scanner')
    vi.spyOn(automatic,'protect').mockRejectedValue(Error('PRIVACY_SCAN'))
    await expect(snapshot(video,controller.signal,automatic)).rejects.toThrow('PRIVACY_SCAN')
    expect(canvas.toDataURL).not.toHaveBeenCalled()
    const manual=frameScanner('manual-demo')
    await expect(snapshot(video,controller.signal,manual)).resolves.toEqual({ms:1000,jpeg:'dGVzdA=='})
    controller.abort()
    await expect(snapshot(video,controller.signal,manual)).rejects.toThrow()
    expect(canvas.toDataURL).toHaveBeenCalledTimes(1)
    expect(frameScanner('automatic')).not.toBe(manual)
  }finally{vi.unstubAllGlobals();vi.restoreAllMocks()}
})

it('only corrects a complete conflicting spoken threshold on the active screen',()=>{
  const read={type:'observation' as const,seq:2,ms:3000,text:'',question:'',table:'',skill:'filter',
    issue:'boundary',value:'23'}
  expect(mismatchedThreshold(read,'Trên 15 phút hay dưới?')).toBe(true)
  for(const text of ['Có tính đúng 23 phút không?','Trên 2','Giữ dòng nào?','Đúng 23,0?']){
    expect(mismatchedThreshold(read,text)).toBe(false)
  }
  expect(mismatchedThreshold({...read,issue:'none'},'Giữ 10?')).toBe(false)
  expect(mismatchedThreshold({...read,value:'untrusted'},'Giữ 10?')).toBe(false)
})

it('keeps overlapping speech and assistant captions keyed to the right turn',()=>{
  const out:VoiceEvent[]=[]
  const link=new VoiceLink(e=>out.push(e))
  const messages=[
    {type:'caption',id:'a',text:'Tính bằng 15'},
    {type:'heard',id:'u',text:'Không tính'},
    {type:'caption',id:'a',text:'?'},
  ]
  for(const message of messages)link['receive'](JSON.stringify(message))
  expect(out).toEqual(messages)
})

it('normalizes live word boundaries without changing decimal values in the note',()=>{
  expect(captionText(' 15,5 phút ,không tính bằng 15,5 phút ? ')).toBe('15,5 phút, không tính bằng 15,5 phút?')
})
it('samples a changed field, suppresses noise and never accepts a desktop or an unknown surface',()=>{
  const first=new Uint8ClampedArray(4000)
  expect(changed(undefined,first)).toBe(true)
  expect(changed(first,first.slice().fill(1))).toBe(false)
  expect(changed(first,first.slice().fill(250,56,80))).toBe(true)
  const stream=(surface:string)=>({getVideoTracks:()=>[
    {readyState:'live',getSettings:()=>({displaySurface:surface})},
  ]}) as unknown as MediaStream
  for(const kind of ['window','browser'])expect(shareable(stream(kind))).toBe(kind)
  for(const kind of ['unknown','monitor','camera'])expect(shareable(stream(kind))).toBeUndefined()
  expect(shareable()).toBeUndefined()
})
it('flags a misheard number for review without overwriting a spoken correction',()=>{
  const {program}=example('filter')
  expect(compareNoteNumbers('Hơn 10 phút. Đúng 15 thì bỏ.',program)).toEqual({steps:'15',note:'10'})
  expect(compareNoteNumbers('Hơn 15 phút',program)).toBeUndefined()
  expect(compareNoteNumbers('Hơn 10 phút')).toBeUndefined()
})
it('sends the numeric question, never row data, text inputs or applied step arguments',()=>{
  const state={program:{source:'incidents',steps:[{skill:'sort',args:['hidden','asc']}]},
    sheet:{fields:{acknowledged:'number' as const},rows:[{code:'hidden'}]},
    action:{skill:'filter',args:['acknowledged','','15']},guide:{text:'local',answers:[]}}
  expect(JSON.parse(sheetContext(state))).toEqual({table:'incidents',steps:['sort'],
    question:{skill:'filter',left:'acknowledged',right:'15'}})
  state.action.args[2]='private note'
  expect(JSON.parse(sheetContext(state))).toEqual({table:'incidents',steps:['sort'],question:null})
})
function example(id:string,op='>'):Episode {
  return {id,time:10,program:{source:'incidents',steps:[{skill:'filter',args:['acknowledged',op,'15']}]}}
}
it('covers quiet clips as well as changes, with no duplicate frames',()=>{
  const samples=Array.from({length:60},(_,i)=>({ms:250*i,change:i===23?9:.1}))
  const frames=keyframes(samples)
  expect(frames).toHaveLength(12)
  expect(frames).toContain(23*250)
  expect(frames[0]).toBe(0)
  expect(frames.at(-1)).toBe(59*250)
  expect(frames).toEqual([...new Set(frames)].sort((a,b)=>a-b))
})
it('asks about meaningful boundaries before recording a comparison',()=>{
  let value=''
  const step={skill:'filter',args:['amount','','12']}
  const guide=guidance(en,step,(_,v)=>{value=v})
  expect(guide?.text).toContain('exactly 12')
  guide?.answers.find(a=>a.label==='>=')?.apply()
  expect(value).toBe('>=')
  step.args[1]=value
  expect(guidance(en,step,()=>{})).toBeUndefined()
  expect(describe(step,en)).toBe('amount >= 12')
})
it('counts only distinct, completed active episodes and keeps variants separate',()=>{
  const journal:Journal={status:'active',episodes:[]}
  for(const status of ['paused','idle','stopped'] as const) {
    expect(remember({...journal,status},example('one')).episodes).toHaveLength(0)
  }
  const first=remember(journal,example('a'))
  expect(remember(first,example('a')).episodes).toHaveLength(1)
  expect(patterns([example('a'),example('a'),example('b','>=')])).toHaveLength(0)
  expect(patterns([example('a'),example('b'),example('c','>=')])[0]).toHaveLength(2)
  expect(Array.from({length:51},(_,i)=>example('r'+i)).reduce(remember,journal).episodes).toHaveLength(40)
})
