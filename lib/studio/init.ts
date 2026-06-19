import { initScheduler } from '@/lib/studio/scheduler'

let initialized = false

export async function ensureSchedulerInit() {
  if (initialized) return

  try {
    await initScheduler()
    initialized = true
    console.log('[Scheduler] Initialized')
  } catch (error) {
    console.error('[Scheduler] Failed to initialize:', error)
  }
}
