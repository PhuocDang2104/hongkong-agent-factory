export type Desk = { id: string; state: string; label: string; count: number }
export type Point = [number, number]
export interface OfficeRenderer {
  mount(host: HTMLElement, select: (deskId: string) => void): void
  render(desks: readonly Desk[], selectedId: string | null): void
  dispose(): void
  overview?(building: boolean): void
  turn?(degrees: number): void
  move(action: 'in' | 'out' | 'fit' | 'focus'): void
}
export type Painter = {
  canvas: HTMLCanvasElement
  project: (index: number) => Point | null
  focus?: (index: number) => Point
  update?: (desks: readonly Desk[], selected: string | null) => void
  hit: (x: number, y: number) => number
  draw: (time: number) => void
  resize: () => void
  dispose: () => void
}
export const ids = ['desk.cam', 'desk.muc', 'desk.bong', 'desk.com']
export type Camera = { zoom: number; x: number; y: number; angle: number; tilt: number }
export const home: Camera = { zoom: 1, x: 0, y: 0, angle: 0, tilt: 53 }
export type Options = {
  building?: boolean
  enter?: () => void
  copies?: number
  onFrame?: () => void
  theme: string
  motion: boolean
  camera: Camera
  light: 'dusk' | 'day' | 'lite'
  error: () => void
}
