import { createElement, useRef } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ChangeSet } from '../src/features/studio/canvasEdits'
import { usePartner } from '../src/features/studio/collaboration/usePartner'
import { starter } from '../src/features/studio/factory'
import { inputWorkflow } from '../src/features/studio/inputReport'
import type { Studio } from '../src/features/studio/model'
import { deskGraph } from '../src/features/studio/pipeline'
import sample from '../src/features/studio/sample.json'
import { openWorkshop, useWorkshop, type Workshop } from '../src/features/studio/useWorkshop'

const auth=vi.hoisted(()=>({signedIn:false}))
vi.mock('../src/features/studio/shared',async original=>{
  const shared=await original<typeof import('../src/features/studio/shared')>()
  const store={verifiedEdits:true,read:()=>undefined,sessions:()=>[],write:()=>Promise.resolve(true)}
  return {...shared,get account(){return auth.signedIn?store:undefined}}
})

function openCanvas(on:boolean,signedIn:boolean,prompt:string,graph=inputWorkflow(['textInput','tableReport'])){
  auth.signedIn=signedIn
  vi.useFakeTimers()
  vi.stubGlobal('location',new URL('https://studio.example/?view=agents'))
  vi.stubGlobal('window',Object.assign(new EventTarget(),{setTimeout,clearTimeout}))
  const apply=vi.fn()
  const canvas={current:{id:starter.id,graph,undo:()=>false,redo:()=>false,apply,editGraph:()=>undefined}}
  let partner!:ReturnType<typeof usePartner>
  let work!:Workshop
  let offer:ChangeSet|undefined
  function TestCanvas(){
    work=useWorkshop(sample as Studio,0,openWorkshop(sample as Studio)!,canvas)
    const submitted=useRef(false)
    offer=work.assistant.offer
    partner=usePartner(work,on,offer,work.assistant.clearOffer)
    // Submit once so React exposes the resulting offer on the second render.
    if(!submitted.current){
      submitted.current=true
      partner.send(prompt)
    }
    return null
  }
  renderToStaticMarkup(createElement(TestCanvas))
  return {partner,apply,offer,work}
}

afterEach(()=>{
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it('keeps the standalone v1 composer skill demo working',async()=>{
  vi.stubEnv('MODE','standalone')
  const {apply}=openCanvas(true,false,'Add limit after Deduplicate',deskGraph('banking'))
  await vi.runAllTimersAsync()
  expect(apply).toHaveBeenCalledTimes(1)
})

it('still stages an approval change in the standalone composer',async()=>{
  vi.stubEnv('MODE','standalone')
  const {apply,offer}=openCanvas(true,false,'Add HITL to output',deskGraph('banking'))
  await vi.runAllTimersAsync()
  expect(apply).not.toHaveBeenCalled()
  expect(offer?.edits).toMatchObject([{op:'add_review'}])
})

it.each([false,true])('rechecks mandatory report approval at Apply with Proactive = %s',async on=>{
  const graph=inputWorkflow(['textInput','tableReport','hitl'])
  const {partner,apply,offer,work}=openCanvas(on,true,'Remove HITL from output',graph)
  expect(offer?.after.graph?.nodes.some(n=>n.data.skill==='hitl')).toBe(false)
  work.run.session.skills=['textInput','tableReport','hitl']
  partner.apply(offer!)
  await vi.runAllTimersAsync()
  expect(apply).not.toHaveBeenCalled()
})

describe.each([false,true])('signed in = %s',signedIn=>{
  describe.each([false,true])('Proactive = %s',on=>{
    it.each([
      ['Add HITL to output',inputWorkflow(['textInput','tableReport']),'hitl'],
      ['Add limit after Deduplicate',deskGraph('banking'),'limit'],
    ] as const)('requires Apply for "%s"',async(prompt,graph,skill)=>{
      const {partner,apply,offer}=openCanvas(on,signedIn,prompt,graph)
      await vi.runAllTimersAsync()
      expect(apply).not.toHaveBeenCalled()
      expect(offer).toMatchObject({before:{graph},prompt})
      expect(offer?.after.graph?.nodes.some(n=>n.data.skill===skill)).toBe(true)
      partner.apply(offer!)
      await vi.runAllTimersAsync()
      expect(apply).toHaveBeenCalledExactlyOnceWith(offer!.after.graph)
    })
    it.each(['Yes','Apply','Đồng ý'])('does not treat "%s" as a click on a pending proposal',async text=>{
      const {partner,apply,offer}=openCanvas(on,signedIn,'Add HITL to output')
      expect(offer).toBeDefined()
      partner.send(text)
      await vi.runAllTimersAsync()
      expect(apply).not.toHaveBeenCalled()
    })
  })
})
