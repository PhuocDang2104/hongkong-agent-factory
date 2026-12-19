import { three } from '#registry'
import { PixelOffice } from './pixel/PixelOffice'
import type { Options } from './OfficeRenderer'
export function createScene(kind: 'three' | 'pixel', options: Options) {
  return kind === 'three' ? three(options) : Promise.resolve(new PixelOffice(options))
}
