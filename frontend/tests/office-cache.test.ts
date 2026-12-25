import { afterEach, describe, expect, it, vi } from 'vitest'
import { Color, DataTexture, InstancedMesh } from 'three'
import { observeScene, sceneLifetime } from '../src/features/studio/sceneRetention'
import { Assets } from '../src/plugins/office3d/atomix/Assets'
import { Kit, Library, disposeScene } from '../src/plugins/office3d/atomix/Kit'
import { platePlan } from '../src/plugins/office3d/atomix/PlatePlan'
import { officePlate } from '../src/plugins/office3d/atomix/RoundOffice'

describe('Office resource lifetime', () => {
  afterEach(() => vi.useRealTimers())
  it('keeps a short detour warm and only expires hidden scenes', () => {
    vi.useFakeTimers()
    const doc = Object.assign(new EventTarget(), { hidden: false })
    const expire = vi.fn()
    const resume = vi.fn()
    const stop = observeScene(doc as Document, true, 8, resume, expire)
    function hide(hidden: boolean) {
      doc.hidden = hidden
      doc.dispatchEvent(new Event('visibilitychange'))
    }
    expect(resume).toHaveBeenCalledTimes(1)
    hide(true)
    vi.advanceTimersByTime(179999)
    expect(expire).not.toHaveBeenCalled()
    hide(false)
    vi.advanceTimersByTime(180000)
    expect(expire).not.toHaveBeenCalled()
    hide(true)
    vi.advanceTimersByTime(180000)
    expect(expire).toHaveBeenCalledTimes(1)
    stop()
    hide(false)
    expect(resume).toHaveBeenCalledTimes(2)
  })
  it('releases an inactive view early on low-memory devices, with timer cleanup', () => {
    vi.useFakeTimers()
    const doc = new EventTarget() as Document
    const expire = vi.fn()
    const resume = vi.fn()
    expect(sceneLifetime()).toBe(180000)
    const stop = observeScene(doc, false, 4, resume, expire)
    vi.advanceTimersByTime(29999)
    doc.dispatchEvent(new Event('visibilitychange'))
    expect(expire).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(expire).toHaveBeenCalledTimes(1)
    expect(resume).not.toHaveBeenCalled()
    stop()
    const cancel = observeScene(doc, false, 2, resume, expire)
    cancel()
    vi.advanceTimersByTime(31000)
    expect(expire).toHaveBeenCalledTimes(1)
  })
})

it('preserves every float in the original office rail transforms and linear colours', () => {
  const tex = new DataTexture()
  const maps = new Map(['oak','metal','stone'].flatMap(id => [id, id+'-n']).map(id => [id, tex] as const))
  const kit = new Kit(new Library(new Assets(new Map(), maps, tex, { value: 0 })))
  officePlate(kit)
  kit.box(3, 2, 1, 1, 1, 1, 0xf0f0f0)
  const group = kit.build('compare')
  const reference = platePlan()
  reference.box(3, 2, 1, 1, 1, 1, 0xf0f0f0)
  for (const [shape, parts] of reference.parts) {
    const mesh = group.children.find(o => o.name === shape) as InstancedMesh
    expect(mesh.count).toBe(parts.length)
    const expected = new Float32Array(parts.length * 16)
    const colors = new Float32Array(parts.length * 3)
    parts.forEach(({matrix, color}, i) => {
      matrix.toArray(expected, 16 * i)
      new Color(color).toArray(colors, 3 * i)
    })
    expect(mesh.instanceMatrix.array).toEqual(expected)
    expect(mesh.instanceColor!.array).toEqual(colors)
  }
  disposeScene(group)
})
