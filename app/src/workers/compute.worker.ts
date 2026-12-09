/// <reference lib="webworker" />
import { TASKS, type TaskName } from '../core/tasks'

self.onmessage = (e: MessageEvent<{ id: number; task: TaskName; args: unknown }>) => {
  const { id, task, args } = e.data
  try {
    const fn = TASKS[task] as (a: unknown) => unknown
    const t0 = performance.now()
    const result = fn(args)
    ;(self as unknown as Worker).postMessage({ id, result, ms: performance.now() - t0 })
  } catch (err) {
    ;(self as unknown as Worker).postMessage({ id, error: (err as Error).message ?? String(err) })
  }
}
