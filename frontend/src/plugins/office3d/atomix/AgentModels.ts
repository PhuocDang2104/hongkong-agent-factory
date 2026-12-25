import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { fetchAgentOffice } from './AgentSource'
import { Assets, Instances } from './Assets'
import { disposeScene } from './Kit'
import type { LiftPose } from './RobotLift'

// The workstation and the Soft 3D assistant are a separate, versioned asset.
// The exterior tour, production floor and 2D views do not request this file.
export async function loadAgentModels(art: Assets, signal: AbortSignal, source = fetchAgentOffice(signal)) {
  const data = await source
  if (signal.aborted) return
  if (data instanceof Error) throw data
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.parseAsync(data, '')
  if (signal.aborted) {
    disposeScene(scene)
    return
  }
  // Each mesh is instanced below and released with the floor by disposeScene.
  return new Assets(agentMeshes(scene), art.maps, art.hdr, art.wind)
}

export function agentMeshes(scene: T.Group) {
  // Keep parts such as Head and Arm out of the district's pedestrian palette.
  const models = new Map<string, T.Mesh<T.BufferGeometry, T.Material>>()
  for (const part of scene.children) {
    if (!(part instanceof T.Mesh) || !(part.material instanceof T.MeshStandardMaterial)) {
      disposeScene(scene)
      throw new Error('Invalid Agents model part ' + part.name)
    }
    const { name } = part
    if (name.endsWith('Lit') || ['EyesL', 'EyesR', 'Face', 'Halo', 'Shirt'].includes(name)) {
      part.material.dispose()
      part.material = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide, toneMapped: false })
    }
    if (name === 'Boots') {
      // The GLB packs two disjoint shoes into one mesh. Partition the triangles
      // once so every desk can reuse the same two independently posed boots.
      const position = part.geometry.getAttribute('position')
      const indices = part.geometry.index!.array
      const left: number[] = [], right: number[] = []
      for (let i = 0; i < indices.length; i += 3) {
        const side = position.getX(indices[i]) < 0 ? left : right
        side.push(indices[i], indices[i + 1], indices[i + 2])
      }
      const other = part.clone()
      other.geometry = part.geometry.clone().setIndex(right)
      other.material = part.material.clone()
      part.geometry.setIndex(left)
      models.set('BootL', part)
      models.set('BootR', other)
    } else models.set(name, part)
  }
  for (const [name, part] of models) part.material.name = 'Agents / ' + name
  return models
}

// Each piece of the tabletop model still uses its original coordinate frame.
// Hinge around a local joint without stretching the face or the short limbs.
function pivot(parent: T.Object3D, x: number, y: number, z: number) {
  const joint = new T.Group()
  joint.position.set(x, y, z)
  const geometry = new T.Group()
  geometry.position.set(-x, -y, -z)
  joint.add(geometry)
  parent.add(joint)
  return { joint, geometry }
}

// Convert the compact model's head pivot and height into the pickup's screen units.
export const compactGrip = { scale: 2.2, headY: 0.54 }

export function softAssistant(crew: Instances, tint: number | T.Color, index: number) {
  const root = new T.Group()
  // The original shell starts 34.36 mm above the soles. Lower it onto the
  // cushion and bring the same two short feet forward into a sitting pose.
  const hip = 0.034363
  const torso = pivot(root, 0, hip, 0)
  torso.joint.position.y = 0
  const bootL = pivot(root, -0.1, 0.106, -0.025)
  const bootR = pivot(root, 0.1, 0.106, -0.025)
  const head = pivot(root, 0, 0.316, 0)
  head.joint.rotation.order = 'YXZ'
  const wave = pivot(root, -0.185, 0.244, -0.014)
  // Tuck the raised elbow just forward of the chair's padded armrest.
  wave.joint.position.set(-0.177, 0, 0.054)
  wave.joint.rotation.set(-0.07, 0.295, 0.2, 'YXZ')
  const arm = pivot(root, 0.185, 0.244, -0.014)
  arm.joint.rotation.order = 'ZYX'
  const smile = new T.Group()
  head.geometry.add(smile)
  const left = pivot(head.geometry, -0.075, 0.503, 0.247)
  const right = pivot(head.geometry, 0.094, 0.521, 0.241)
  const halo = pivot(head.geometry, 0.004, 0.799, 0.024)
  const palette = { 'Agents / BootL': tint, 'Agents / BootR': tint, 'Agents / Ears': tint, 'Agents / Halo': tint }
  const bind = (target: T.Object3D, ...parts: string[]) => {
    for (const name of parts) crew.use(name, target, palette, false)
  }
  bind(torso.geometry, 'Body', 'Shirt')
  bind(bootL.geometry, 'BootL')
  bind(bootR.geometry, 'BootR')
  bind(head.geometry, 'Head', 'Visor', 'Ears')
  bind(smile, 'Face')
  bind(wave.geometry, 'Wave')
  bind(arm.geometry, 'Arm')
  bind(left.geometry, 'EyesL')
  bind(right.geometry, 'EyesR')
  bind(halo.geometry, 'Halo')

  return {
    root,
    pose(visible: boolean, active: boolean, seconds: number, held?: LiftPose) {
      if (visible !== root.visible) root.traverse(part => { part.visible = visible })
      if (!visible) return
      const still = seconds === 0
      const t = seconds + index * 1.723
      const phase = seconds * 4.5 + index * 2.17
      const bounce = still ? 0 : Math.sin(phase) - 0.12 * Math.sin(phase * 2)
      const stretch = 1 + (active ? 0.057 : 0.048) * bounce
      // The cushion contact and feet stay still. A little give in the belly
      // carries the head and hands together, without moving the whole chair.
      torso.joint.scale.y = stretch
      head.joint.position.y = (0.316 - hip) * stretch
      arm.joint.position.y = (0.244 - hip) * stretch
      wave.joint.position.y = arm.joint.position.y + 0.008
      head.joint.rotation.x = -0.105 + (still ? 0 : 0.023 * Math.sin(phase - 0.57))
      head.joint.rotation.y = still ? 0 : 0.069 * Math.sin(t * 1.074)
      wave.joint.rotation.z = 0.2 + (still ? 0 : 0.05 * Math.sin(phase - 0.72))
      arm.joint.rotation.x = still ? 0 : 0.031 * Math.sin(phase - 0.48)
      // Let the legs dangle and bicycle in opposition. The hands follow a
      // little later, with the model's waving hand already pointing up.
      const lift = held?.lift ?? 0
      const effort = lift * (held?.kick ?? 0)
      const kick = held ? effort * Math.sin(held.phase) : 0
      const flap = held ? effort * Math.sin(held.phase - 0.75) : 0
      bootL.joint.position.y = bootR.joint.position.y = 0.106 - 0.066 * lift
      bootL.joint.position.z = bootR.joint.position.z = 0.126 - 0.025 - 0.085 * lift
      bootL.joint.rotation.set(0.38 * lift - 0.95 * kick, -0.16 * lift, -0.27 * lift)
      bootR.joint.rotation.set(0.38 * lift + 0.95 * kick, 0.16 * lift, 0.27 * lift)
      wave.joint.rotation.z += 0.64 * lift + 0.62 * flap
      arm.joint.rotation.x -= 0.39 * lift
      arm.joint.rotation.y = 1.04 * lift
      arm.joint.rotation.z = 0.5 * lift + 0.74 * flap
      head.joint.rotation.z = held ? -0.52 * held.roll * lift : 0
      head.joint.rotation.y -= 0.12 * kick
      head.joint.rotation.x -= 0.07 * flap
      const blink = still ? 0 : Math.max(0, Math.cos(t * 1.46 + 0.8)) ** 160
      left.joint.scale.y = right.joint.scale.y = 1 - 0.91 * blink
      halo.joint.scale.setScalar(active ? 1.12 : 1)
      const reacting = lift > 0.25
      smile.visible = left.geometry.visible = right.geometry.visible = !reacting
      return reacting ? head.geometry : undefined
    },
  }
}
