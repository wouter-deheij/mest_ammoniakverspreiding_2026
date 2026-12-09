import { useEffect, useRef, useState } from 'react'
import { TASKS, type TaskArgs, type TaskName, type TaskResult } from '../core/tasks'

let worker: Worker | null = null
let nextId = 1
const pending = new Map<number, (m: { result?: unknown; error?: string; ms?: number }) => void>()

function getWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null
  if (!worker) {
    worker = new Worker(new URL('../workers/compute.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e) => {
      const cb = pending.get(e.data.id)
      pending.delete(e.data.id)
      cb?.(e.data)
    }
  }
  return worker
}

/** Voer een taak uit in de achtergrond (Web Worker), of direct als er geen worker is */
export function runTask<T extends TaskName>(task: T, args: TaskArgs<T>): Promise<{ result: TaskResult<T>; ms: number }> {
  const w = getWorker()
  if (!w) {
    const t0 = performance.now()
    const result = (TASKS[task] as (a: TaskArgs<T>) => TaskResult<T>)(args)
    return Promise.resolve({ result, ms: performance.now() - t0 })
  }
  const id = nextId++
  return new Promise((resolve, reject) => {
    pending.set(id, (m) => (m.error ? reject(new Error(m.error)) : resolve({ result: m.result as TaskResult<T>, ms: m.ms ?? 0 })))
    w.postMessage({ id, task, args })
  })
}

/**
 * Rekent `task` opnieuw zodra `args` verandert (null = niets doen). Verouderde antwoorden worden
 * genegeerd; de vorige uitkomst blijft zichtbaar tot de nieuwe klaar is.
 */
export function useWorkerTask<T extends TaskName>(task: T, args: TaskArgs<T> | null) {
  const [state, setState] = useState<{ data: TaskResult<T> | null; busy: boolean; error: string | null; ms: number }>({ data: null, busy: false, error: null, ms: 0 })
  const latest = useRef(0)
  useEffect(() => {
    if (!args) {
      setState({ data: null, busy: false, error: null, ms: 0 })
      return
    }
    const my = ++latest.current
    setState((s) => ({ ...s, busy: true, error: null }))
    runTask(task, args).then(
      ({ result, ms }) => { if (my === latest.current) setState({ data: result, busy: false, error: null, ms }) },
      (e: Error) => { if (my === latest.current) setState((s) => ({ ...s, busy: false, error: e.message })) },
    )
  }, [task, args])
  return state
}
