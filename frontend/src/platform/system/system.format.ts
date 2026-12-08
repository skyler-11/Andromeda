import type { JobInfo } from './system.api'

export type JobStatus = 'running' | 'failing' | 'ok' | 'notRun'

/** Running wins; a failure newer than the last success is Failing; no success yet is Not run. */
export function jobStatus(job: JobInfo): JobStatus {
  if (job.running) return 'running'
  const failure = job.lastFailureAt ? Date.parse(job.lastFailureAt) : undefined
  const success = job.lastSuccessAt ? Date.parse(job.lastSuccessAt) : undefined
  if (failure !== undefined && (success === undefined || failure > success)) return 'failing'
  return success !== undefined ? 'ok' : 'notRun'
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} KB`
  return `${(bytes / 1024 / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`
}

/** "3 d 4 h", "2 h 5 min", "45 s": the two largest units are enough to read uptime at a glance. */
export function formatDuration(totalSeconds: number): string {
  const parts: [number, string][] = [
    [Math.floor(totalSeconds / 86400), 'd'],
    [Math.floor((totalSeconds % 86400) / 3600), 'h'],
    [Math.floor((totalSeconds % 3600) / 60), 'min'],
    [Math.floor(totalSeconds % 60), 's'],
  ]
  const first = parts.findIndex(([value]) => value > 0)
  if (first === -1) return '0 s'
  return parts
    .slice(first, first + 2)
    .filter(([value]) => value > 0)
    .map(([value, unit]) => `${value} ${unit}`)
    .join(' ')
}

export function formatMs(ms: number): string {
  return ms >= 1000 ? `${(ms / 1000).toLocaleString(undefined, { maximumFractionDigits: 2 })} s` : `${Math.round(ms)} ms`
}

export const SLOW_P95_MS = 1000
