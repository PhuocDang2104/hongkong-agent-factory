import * as T from 'three'
import type { Library } from './Kit'

// The presentation storey stays on the shaft when the crown rises. It is also
// the bridge below Agents, so the same glass and mullions survive the cutaway.
export function studioTower(library: Library, glass: T.Material, tour: boolean) {
  const building = library.art.models.get('hennessy')!
  const upper = new T.Group(), lower = new T.Group(), base = new T.Group(), gallery = new T.Group()
  for (const part of building.children) {
    if (part.name === 'Gallery' && tour) continue
    const layer = part.clone()
    layer.traverse(obj => {
      if (!(obj instanceof T.Mesh)) return
      if (obj.material.name === 'Vision') obj.material = glass
      obj.castShadow = obj.material.name !== 'Lobby'
      obj.receiveShadow = true
    })
    if (part.name === 'Gallery') gallery.add(layer)
    else if (part.name === 'Crown') upper.add(layer)
    else if (part.name === 'Shaft') lower.add(layer)
    else base.add(layer)
  }
  return { upper, lower, base, gallery }
}
