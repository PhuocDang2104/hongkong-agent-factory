// One silhouette per department. A worker keeps the same coat and jacket everywhere.
const species = {
  product: 'Fox',
  architecture: 'Owl',
  engineering: 'Cat',
  quality: 'Raccoon',
  operations: 'Penguin',
} as const

function coat(room: keyof typeof species, fur: number, shade: number, jacket: number) {
  return { room, animal: species[room], fur, shade, jacket }
}
export type Mascot = ReturnType<typeof coat>
export const mascots: Record<string, Mascot> = {
  iris: coat('product', 0xff9436, 0xc55224, 0x2561ed),
  ava: coat('product', 0xeb6471, 0x99364c, 0x27577e),
  owen: coat('architecture', 0xad754b, 0x603843, 0x258d9a),
  atlas: coat('architecture', 0x9276d7, 0x443470, 0x424bc7),
  mia: coat('engineering', 0xffac46, 0xca6125, 0x2650e9),
  kai: coat('engineering', 0x627799, 0x293955, 0x0e9993),
  nova: coat('engineering', 0xe596c6, 0xa54585, 0x863ee0),
  theo: coat('quality', 0x93a7ba, 0x35445e, 0x2972eb),
  zara: coat('quality', 0x75c5b1, 0x185957, 0x2f5368),
  jude: coat('operations', 0x234c85, 0x172d59, 0x157ebc),
}
export type Voxel = [x: number, y: number, z: number, width: number, height: number, depth: number, color: number]
export const ink = 0x101e36, cream = 0xfff5e0
// Dimensions are in pixels. Face details project onto the same grid in the directory.
export function face({ animal, fur, shade, jacket }: Mascot) {
  const blocks: Voxel[] = []
  const box = (...v: Voxel) => blocks.push(v)
  const bird = animal === 'Penguin' || animal === 'Owl'
  const fox = animal === 'Fox'
  const cat = animal === 'Cat'
  const raccoon = animal === 'Raccoon'
  box(0, 0, 0, 14, 12, 10, fur)
  box(0, 0, 0, 16, 8, 8, fur)
  box(0, 0, 0, 12, 10, 11, fur)
  box(0, 6.5, 0, 10, 1, 8, fur)
  box(0, -5.5, 0.5, 12, 1, 9.2, cream)
  box(0, -4, 5.3, 10, 2, 0.6, cream)
  if (cat) {
    box(0, 5, 4.93, 2, 2, 1.24, shade)
    box(0, 6.84, 1.5, 2, 0.4, 5, shade)
    box(0, 3.5, 5.5, 1, 1, 0.18, shade)
  }
  if (animal === 'Penguin') {
    box(0, -2, 5.52, 10, 6, 0.32, cream)
    box(-1, 7.5, 0, 2, 1, 3, shade)
    box(-2.5, 8.5, 0, 1, 1, 2, shade)
  }
  for (const s of [-1, 1]) {
    if (cat || fox || raccoon) {
      // Stepped ear silhouette, visible also in side profile.
      const height = fox ? 4 : raccoon ? 2 : 3
      box(s * 5.5, 6, -0.5, 5, 2, 5, fur)
      box(s * 6, 7 + height / 2, -0.5, 4, height, 4, fur)
      box(s * 6, 6 + height / 2, 2.05, 2, height, 0.5, raccoon ? shade : 0xff9390)
      box(s * 6.5, 7.5 + height, -0.5, 3, 1, 3, fox ? ink : shade)
      box(s * 6.5, 6.5 + height, 1.6, 3, 1, 0.4, fox ? ink : shade)
    }
    if (animal === 'Owl') {
      box(s * 5, 6.5, 0, 4, 1, 8, shade)
      box(s * 6, 7.5, 0, 2, 1, 6, shade)
      box(s * 3, 4.5, 5.4, 2, 1, 0.36, cream)
      box(s * 3.5, 0.5, 5.6, 5, 5, 0.8, 0xffb733)
      box(s * 3.5, 0.5, 6, 3, 4, 0.15, shade)
    }
    if (raccoon) {
      box(s * 4, 0.5, 5.36, 6, 5, 0.66, shade)
      box(s * 7.45, 0.5, -0.5, 1.2, 5, 9, shade)
      box(s * 4, 3.5, 5.1, 4, 1, 1, cream)
      box(s * 2, 0, 5.68, 2, 4, 0.3, shade)
    }
    if (bird) {
      box(s * 3.5, 0.5, 5.48, 5, 7, 0.44, cream)
      box(s * 6, 0.5, 5.22, 2, 5, 0.62, cream)
      box(s * 4.5, -3, 5.4, 3, 2, 0.63, cream)
    }
    if (fox || raccoon) {
      box(s * 7, -1, 4.5, 2, 2, 1.7, cream)
      box(s * 5.5, -3, 5.1, 3, 2, 1.3, cream)
      box(s * 7.5, -2, -0.1, 1.1, 4, 8.3, cream)
      box(s * 7, -4.5, 2.5, 2, 1, 4, cream)
    }
    if (cat) {
      box(s * 3, 5, 5.5, 2, 2, 0.2, shade)
      box(s * 3, 6.84, 1, 2, 0.4, 6, shade)
      box(s * 7.9, 1, 1.5, 0.3, 2, 5, shade)
      box(s * 7.9, -2, 2, 0.3, 1, 4, shade)
      box(s * 6.9, -2.4, 5.68, 3.8, 0.55, 0.6, ink)
      box(s * 6.5, -3.7, 5.62, 3, 0.55, 0.5, ink)
    }
    if (!bird) {
      box(s * 2, -2.75, 5.72, 4, 2.5, 0.8, cream)
      box(s * 1, -1.5, 5.69, 2, 2, 0.64, cream)
      box(s * 1.25, -3, 6.14, 1.3, 0.55, 0.34, ink)
    }
    box(s * 5.35, -1.52, 5.85, 1.85, 0.95, 0.44, 0xff8b88)
    if (cat || fox) {
      box(s * 8, 1, -1, 1.6, 5, 4.6, ink)
      box(s * 8.7, 1, -1, 1.1, 3.5, 3.4, jacket)
      box(s * 9.18, 1, -1, 0.3, 1.2, 1.2, 0xa2f5ff)
    }
  }
  if (bird) {
    box(0, -1.55, 6.26, 3, 1.6, 1.6, 0xffae1e)
    box(0, -2.65, 6, 1.5, 0.82, 1, 0xea7222)
  } else {
    box(0, -1.5, 6.2, 2, 1, 0.64, cat ? 0xce526b : ink)
    box(0, -2.25, 6.17, 0.85, 0.7, 0.38, ink)
  }
  return blocks
}
export const pupil: Voxel[] = [
  [0, 0, 0, 2.28, 2.92, 0.62, 0x0c172b],
  [-0.5, 0.65, 0.32, 0.92, 1, 0.2, 0xffffff],
  [0.56, -0.84, 0.32, 0.58, 0.56, 0.15, 0x499bbc],
]
