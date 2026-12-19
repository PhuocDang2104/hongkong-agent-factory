import type { OfficeRenderer, Options } from '@/features/office/renderers/OfficeRenderer'
export const installed: boolean = false
export async function three(_options: Options): Promise<OfficeRenderer> {
  throw Error('NO_PLUGIN')
}
