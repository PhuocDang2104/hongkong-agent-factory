import type { Options } from '@/features/office/renderers/OfficeRenderer'
export const installed = true
export async function three(options: Options) {
  const { ThreeOffice } = await import('./ThreeOffice')
  return new ThreeOffice(options)
}
