// elkjs switches to its own message protocol when imported in a worker.
// Use its synchronous adapter inside this dedicated layout worker. The adapter
// restores self after startup, but native WorkerGlobalScope.self is read-only.
Object.defineProperties(globalThis, {
  document: { value: null },
  self: { value: globalThis, writable: true, configurable: true },
})
export {}
