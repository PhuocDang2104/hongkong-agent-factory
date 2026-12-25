import { inflateSync } from 'three/addons/libs/fflate.module.js'
import type { Shape } from './InstancePlan'

// Preserve the original canvas values, including partially transparent pixels.
// Decoding a PNG through an Image element changes alpha rounding at the edges.
declare const __OFFICE_CONTACT__: string
const unpack = (data: string) => inflateSync(Uint8Array.from(atob(data), char => char.charCodeAt(0)))
export function contactLight() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 96
  const values = new Uint8ClampedArray(unpack(__OFFICE_CONTACT__))
  canvas.getContext('2d')!.putImageData(new ImageData(values, 96, 96), 0, 0)
  return canvas
}

// Keep this data with the optional 3D module and let it stay cached even
// when Studio's interaction code changes.
declare const __OFFICE_PLATE__: { shape: Shape; packed: string }[]
export const plate = __OFFICE_PLATE__.map(({ shape, packed }) => {
  const bytes = unpack(packed)
  const data = new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4)
  return { shape, data }
})
