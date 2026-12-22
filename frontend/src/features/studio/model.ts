export interface Room {
  id: string
  name: string
  responsibility: string
}
export interface Agent {
  id: string
  name: string
  role: string
  room: string
}
export interface Task {
  id: string
  agent: string
  title: string
  artifact: string
  detail: string
  start: number
  end: number
}
export interface Studio {
  bank?: import('./bank').Bank
  schema_version: 1
  project: string
  started: number
  now: number
  duration: number
  rooms: Room[]
  agents: Agent[]
  tasks: Task[]
}
export const state = (task: Task, t: number) =>
  t < task.start ? 'Queued' : t < task.end ? 'Working' : 'Done'
export function snapshot(data: Studio, t: number) {
  const time = ((t % data.duration) + data.duration) % data.duration
  const get = (id: string) => data.tasks.find((task) => task.agent === id)!
  const agents = data.agents.map((agent) => ({
    ...agent,
    task: get(agent.id),
    state: state(get(agent.id), time),
  }))
  const complete = data.tasks.filter((task) => task.end <= time)
  const active = agents.filter((agent) => agent.state === 'Working')
  const events = data.tasks
    .flatMap((task) => [
      { time: task.start, task, verb: 'started' },
      { time: task.end, task, verb: 'completed' },
    ])
    .filter((event) => event.time <= time)
    .sort((a, b) => b.time - a.time)
  return { time, agents, complete, active, events }
}
export function stamp(seconds: number) {
  return [Math.floor(seconds / 60), Math.floor(seconds % 60)].map((n) => String(n).padStart(2, '0')).join(':')
}
