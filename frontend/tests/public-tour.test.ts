import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Studio } from '../src/features/studio/model'

async function studio(host = 'studio.example.test', recorder = 'public') {
  vi.resetModules()
  vi.stubGlobal('location', { origin:'https://'+host, hostname:host, search:'?view=canvas&project=chat-to-excel' })
  vi.stubEnv('VITE_ATOMS_STUDIO_HOST','studio.example.test')
  vi.stubEnv('VITE_ATOMS_SHEET_HOST','sheets.example.test')
  vi.stubEnv('VITE_ATOMS_RECORDER', recorder)
  return import('../src/features/studio/deployment')
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('Public product tour', () => {
  it('enables the tour without the local preview or recorder workspace', async () => {
    expect(await studio()).toMatchObject({productTourEnabled:true,guidePreview:false,recorderEnabled:true,recorderWorkspaceEnabled:false})
    const {factoryEntry}=await import('../src/features/studio/mirror/visit')
    expect(factoryEntry()).toBe('/?view=agents&intro=1')
  })
  it('does not enable the tour on Sheets, other origins, the recorder workspace or private deployments', async () => {
    expect((await studio('sheets.example.test')).productTourEnabled).toBe(false)
    expect((await studio('other.example.test')).productTourEnabled).toBe(false)
    expect((await studio(undefined,'true')).productTourEnabled).toBe(false)
    vi.stubEnv('VITE_ATOMS_PRIVATE','true')
    expect((await studio()).productTourEnabled).toBe(false)
  })
  it('runs four synthetic requests on the guest Canvas and preserves the existing starter',async()=>{
    await studio()
    const {openWorkshop}=await import('../src/features/studio/useWorkshop')
    const {starter}=await import('../src/features/studio/factory')
    const {desksFor,initialRecord,defaultWorkflow,executeCanvas}=await import('../src/features/studio/operations')
    const workshop=openWorkshop({} as Studio)!
    expect(workshop.project?.id).toBe('chat-to-excel')
    expect(starter.id).toBe('industry-radar')
    const desk=desksFor(workshop.sessions).find(d=>d.id==='chat-to-excel')!
    expect(desk.version).toBe(1)
    const state=initialRecord(desk)
    const {receipt}=executeCanvas(desk,state,defaultWorkflow(desk,state),1000)
    expect(receipt.sheet?.rows).toEqual([
      {Item:'Laptop',Quantity:2},{Item:'Mouse',Quantity:5},{Item:'Monitor',Quantity:3},{Item:'Cable',Quantity:8},
    ])
  })
})
