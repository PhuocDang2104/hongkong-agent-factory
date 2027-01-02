import {afterEach,expect,it,vi} from 'vitest'
import {maskLocal,protectedHistory} from '../src/features/studio/supplier/privacy'
import {privateRegions,redraw,type ScanLine} from '../src/features/studio/privateMedia'
import {projectChat} from '../src/features/studio/conversation'

afterEach(()=>vi.unstubAllGlobals())

it('masks contextual identity and contact details across scripts, without destroying amounts or aliases',()=>{
  const safe='Total 12345678 VND | 123456789 USD | 2027-06-30 | REF-12345678\nSO-7419232'
  expect(maskLocal(safe)).toBe(safe)
  const text='Hong Kong ID is UT 835716 2\nHKID là J741293A\n身份證是W7240032\nPhone: 12345678\n姓名：陳明\nFull name: [PERSON_TWELVELETTER]'
  const clean='Hong Kong ID is [masked]\nHKID là [masked]\n身份證是[masked]\nPhone: [••••]\n姓名：[masked]\nFull name: [PERSON_TWELVELETTER]'
  expect(maskLocal(text)).toEqual(clean)
  expect(maskLocal(clean)).toEqual(clean)
  expect(maskLocal('ATOMS Order Tracker')).toBe('ATOMS Order Tracker')
  expect(maskLocal('Call +852 (1234) 5678')).toBe('Call [••••]')
  expect(maskLocal('My name is Sample Person and I need help.')).toBe('My name is [masked] and I need help.')
})

it('redacts nested choices without changing receipt identities',()=>{
  const digest='7'.repeat(64)
  const state={id:'6a7139c8-341a-43a7-8964-fb3eda2100dd',digest,user:'HKID T554701(1)',reply:'person@example.test',
    discovery:{choices:['call 0987654321','Token: secret-value']},notes:['Full name: Sample Person']}
  expect(protectedHistory(state)).toEqual({...state,user:'HKID [masked]',reply:'[email]',
    discovery:{choices:['call [••••]','Token: [••••]']},notes:['Full name: [masked]']})
})

it('keeps the live signed preview intact and expires only a changed persisted preview',()=>{
  const discovery={stage:'ready',ticket:'approved',expires:555,review:{code:'return 12345678'}}
  const saved=protectedHistory({discovery})
  expect(saved.discovery).toEqual({stage:'ready',ticket:'approved'})
  expect(discovery.review.code).toBe('return 12345678')
  const safe={...discovery,review:{code:'return 40'}}
  expect(protectedHistory({discovery:safe}).discovery).toEqual(safe)
  expect(maskLocal('XX-12345678 INV-12345678')).toBe('XX-[••••] INV-12345678')
})

it('upgrades legacy persisted project messages on first read',()=>{
  const raw=[{id:'turn',user:'HK ID is D7324190',reply:'Contact demo@example.test'}]
  const setItem=vi.fn()
  vi.stubGlobal('localStorage',{getItem:(key:string)=>key.includes('atoms.pip.project.')?JSON.stringify(raw):null,setItem})
  const expected=[{id:'turn',user:'HK ID is [masked]',reply:'Contact [email]'}]
  expect(projectChat('project')).toEqual(expected)
  expect(setItem).toHaveBeenCalledWith(expect.any(String),JSON.stringify(expected))
})

function line(text:string,x0:number,y0:number,confidence=90):ScanLine{
  const word={text,confidence,bbox:{x0,y0,x1:x0+100,y1:y0+18}}
  return {...word,words:[word]}
}
it('withholds split values under identity labels, low confidence OCR and contact addresses',()=>{
  const safe=line('Product',230,10)
  const hidden=[line('HKID',20,50),line('U 8230 456',20,80),line('???',250,110,20),line('test@example.test',250,140)]
  const regions=privateRegions([safe,...hidden])
  expect(regions.visible).toEqual([safe.bbox])
  expect(regions.hidden).toEqual(hidden.map(h=>h.bbox))
})
it('only copies approved crops onto a fresh image and covers overlapping private regions',()=>{
  const source={width:800,height:400} as HTMLCanvasElement
  const context={drawImage:vi.fn(),fillRect:vi.fn()}
  const result={getContext:()=>context}
  vi.stubGlobal('document',{createElement:()=>result})
  expect(redraw(source,[line('Summary',40,32),line('Phone: 91234567',50,132)])).toBe(result)
  expect(context.drawImage).toHaveBeenCalledTimes(1)
  expect(context.drawImage).toHaveBeenCalledWith(source,40,32,100,18,40,32,100,18)
  expect(context.fillRect.mock.calls).toEqual([[0,0,800,400],[47,129,106,24]])
})
it('refuses to export a raster when OCR found no safe text',()=>{
  for(const lines of [[],[line('Only text',0,0,5)],[line('password: secret-value',0,0)]]){
    expect(()=>redraw({} as HTMLCanvasElement,lines)).toThrow('PRIVATE_FRAME')
  }
})
