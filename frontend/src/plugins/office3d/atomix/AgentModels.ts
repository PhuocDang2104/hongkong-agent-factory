import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import officeUrl from './AgentOffice.glb?url'
import { Assets, Instances } from './Assets'
import { disposeScene } from './Kit'
import type { LiftPose } from './RobotLift'

// The workstation and the Soft 3D assistant are a separate, versioned asset.
// The exterior tour, production floor and 2D views do not request this file.
export async function loadAgentModels(art: Assets, signal: AbortSignal) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const { scene } = await loader.loadAsync(officeUrl)
  if (signal.aborted) {
    disposeScene(scene)
    return
  }
  // Keep parts such as Head and Arm out of the district's pedestrian palette.
  const models = new Map<string, T.Object3D>()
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
    part.material.name = 'Agents / ' + name
    models.set(name, part)
  }
  // Each mesh is instanced below and released with the floor by disposeScene.
  return new Assets(models, art.maps, art.hdr, art.wind)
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
export const compactGrip = { scale: 2, headY: 0.54 }

export function softAssistant(crew: Instances, tint: number, index: number) {
  const root = new T.Group()
  // The original shell starts 34.36 mm above the soles. Lower it onto the
  // cushion and bring the same two short feet forward into a sitting pose.
  const hip = 0.034363
  const torso = pivot(root, 0, hip, 0)
  torso.joint.position.y = 0
  const feet = new T.Group()
  feet.position.z = 0.126
  root.add(feet)
  const head = pivot(root, 0, 0.316, 0)
  head.joint.rotation.order = 'YXZ'
  const wave = pivot(root, -0.185, 0.244, -0.014)
  // Tuck the raised elbow just forward of the chair's padded armrest.
  wave.joint.position.set(-0.177, 0, 0.054)
  wave.joint.rotation.set(-0.07, 0.295, 0.2, 'YXZ')
  const arm = pivot(root, 0.185, 0.244, -0.014)
  const left = pivot(head.geometry, -0.075, 0.503, 0.247)
  const right = pivot(head.geometry, 0.094, 0.521, 0.241)
  const halo = pivot(head.geometry, 0.004, 0.799, 0.024)
  const palette = { 'Agents / Boots': tint, 'Agents / Ears': tint, 'Agents / Halo': tint }
  const bind = (target: T.Object3D, ...parts: string[]) => {
    for (const name of parts) crew.use(name, target, palette, false)
  }
  bind(torso.geometry, 'Body', 'Shirt')
  bind(feet, 'Boots')
  bind(head.geometry, 'Head', 'Visor', 'Face', 'Ears')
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
      // Pose only the carried robot. All lift offsets vanish again on landing.
      const lift = held?.lift ?? 0
      const kick = held ? lift * held.kick * Math.sin(held.phase) : 0
      head.joint.rotation.z = held ? -0.4 * held.roll * lift : 0
      feet.rotation.x = 0.18 * kick
      arm.joint.rotation.z = 0.38 * lift + 0.18 * kick
      wave.joint.rotation.z += 0.12 * kick
      const blink = still ? 0 : Math.max(0, Math.cos(t * 1.46 + 0.8)) ** 160
      left.joint.scale.y = right.joint.scale.y = 1 - 0.91 * blink
      halo.joint.scale.setScalar(active ? 1.12 : 1)
    },
  }
}
