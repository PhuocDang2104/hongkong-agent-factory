// Both working floors, the glazed bridge and the full tower share this cylinder.
// Use the source asset's radius only for baked coordinates and texture density.
export const radius = 21.6
export const assetRadius = 18.4
export const radialOffset = radius - assetRadius
export const lanternRadius = radius - 4.83
export const lobbyRadius = radius - 3.6
export const storey = 4.25
export const glassLine = -0.55
export const grade = -82
export const podium = glassLine - 15 * storey
export const crown = glassLine + 3 * storey
export const windowArc = Math.PI / 7
