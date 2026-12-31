export type Runtime = {
  model: 'rules' | 'qwen' | 'deepseek'
  three_enabled: boolean
  qa: boolean
  voice: boolean
  has_session: boolean
}
export function supports3d(cfg: Runtime) {
  if (!cfg.three_enabled || window.innerWidth < 768) return false
  const gl = document.createElement('canvas').getContext('webgl2')
  gl?.getExtension('WEBGL_lose_context')?.loseContext()
  return Boolean(gl)
}
