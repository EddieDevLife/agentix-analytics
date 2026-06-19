import { NextRequest, NextResponse } from 'next/server'
import {
  createWorkflow,
  getWorkflow,
  updateWorkflow,
  deleteWorkflow,
  listWorkflows,
  recordWorkflowRun,
  type WorkflowCreateInput,
  type WorkflowUpdateInput,
} from '@/lib/studio/workflow-store'
import { requireAgentixAuth } from '@/lib/security/agentix-auth'

export async function GET(request: NextRequest) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const id = request.nextUrl.searchParams.get('id')
  const tags = request.nextUrl.searchParams.getAll('tags')
  const limit = parseInt(request.nextUrl.searchParams.get('limit') || '50')

  // Get single workflow
  if (id) {
    const workflow = getWorkflow(id)
    if (!workflow) {
      return NextResponse.json({ ok: false, error: 'Workflow not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true, workflow })
  }

  // List workflows
  const result = listWorkflows(tags.length > 0 ? tags : undefined, limit)
  return NextResponse.json({ ok: true, workflows: result.workflows, total: result.total })
}

export async function POST(request: NextRequest) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const body = await request.json().catch(() => null) as {
    action?: string
    id?: string
    name?: string
    workflow?: WorkflowCreateInput['workflow']
    tags?: string[]
    notes?: string
    mode?: 'preview' | 'execute'
  } | null

  if (!body) {
    return NextResponse.json({ ok: false, error: 'Invalid request body.' }, { status: 400 })
  }

  const action = body.action || 'create'

  // Create workflow
  if (action === 'create') {
    if (!body.name || !body.workflow) {
      return NextResponse.json(
        { ok: false, error: 'name and workflow are required for create.' },
        { status: 400 },
      )
    }
    const created = createWorkflow({
      name: body.name,
      workflow: body.workflow,
      tags: body.tags,
      notes: body.notes,
    })
    return NextResponse.json({ ok: true, workflow: created }, { status: 201 })
  }

  // Update workflow
  if (action === 'update') {
    if (!body.id) {
      return NextResponse.json({ ok: false, error: 'id is required for update.' }, { status: 400 })
    }
    const updateInput: WorkflowUpdateInput = {}
    if (body.name !== undefined) updateInput.name = body.name
    if (body.workflow !== undefined) updateInput.workflow = body.workflow
    if (body.tags !== undefined) updateInput.tags = body.tags
    if (body.notes !== undefined) updateInput.notes = body.notes

    const updated = updateWorkflow(body.id, updateInput)
    if (!updated) {
      return NextResponse.json({ ok: false, error: 'Workflow not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true, workflow: updated })
  }

  // Delete workflow
  if (action === 'delete') {
    if (!body.id) {
      return NextResponse.json({ ok: false, error: 'id is required for delete.' }, { status: 400 })
    }
    const deleted = deleteWorkflow(body.id)
    if (!deleted) {
      return NextResponse.json({ ok: false, error: 'Workflow not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true, message: 'Workflow deleted.' })
  }

  // Record workflow run
  if (action === 'record_run') {
    if (!body.id) {
      return NextResponse.json({ ok: false, error: 'id is required for record_run.' }, { status: 400 })
    }
    const mode = body.mode === 'execute' ? 'execute' : 'preview'
    const recorded = recordWorkflowRun(body.id, mode)
    if (!recorded) {
      return NextResponse.json({ ok: false, error: 'Workflow not found.' }, { status: 404 })
    }
    return NextResponse.json({ ok: true, workflow: recorded })
  }

  return NextResponse.json({ ok: false, error: 'Invalid action.' }, { status: 400 })
}

export async function DELETE(request: NextRequest) {
  const authError = await requireAgentixAuth(request)
  if (authError) return authError

  const body = await request.json().catch(() => null) as { id?: string } | null

  if (!body?.id) {
    return NextResponse.json({ ok: false, error: 'id is required.' }, { status: 400 })
  }

  const deleted = deleteWorkflow(body.id)
  if (!deleted) {
    return NextResponse.json({ ok: false, error: 'Workflow not found.' }, { status: 404 })
  }
  return NextResponse.json({ ok: true, message: 'Workflow deleted.' })
}
