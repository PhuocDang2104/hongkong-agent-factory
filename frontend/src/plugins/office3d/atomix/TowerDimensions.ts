import plan from './TowerPlan.json'

// Blender, the baked glass panels and the camera all use this square section.
export const side = plan.side
export const halfSpan = side / 2
export const bays = plan.bays
export const bayWidth = side / bays
export const { storey, glassLine } = plan

// Preserve the original street offsets, GLB furniture anchors and texture density.
export const assetRadius = 18.4
export const radialOffset = 3.2
export const lanternRadius = 16.77
export const lobbyRadius = 18
export const grade = -82
export const podium = glassLine - 15 * storey
export const crown = glassLine + 3 * storey
