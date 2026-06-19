import { NextResponse } from 'next/server'
import { ensureSchedulerInit } from '@/lib/studio/init'

export async function GET() {
  await ensureSchedulerInit()
  return NextResponse.json({ ok: true, message: 'Analytics API healthy' })
}
