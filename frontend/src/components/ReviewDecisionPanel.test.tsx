import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { api } from '../lib/api'
import type { ComplianceReport, ContentCandidate } from '../types'
import { ReviewDecisionPanel } from './ReviewDecisionPanel'

const candidate = {
  id: 'desk-candidate', current_version: 3, content_version_id: 'version-3',
  payload: { recommended_title: '书桌笔记', body: '纸笔记录。' },
} as ContentCandidate
const passing: ComplianceReport = {
  id: 'report', content_version_id: 'version-3', has_blockers: false, deterministic_pass: true,
  semantic_pass: true, summary: '', findings: [],
}

function renderPanel(report = passing) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(<QueryClientProvider client={client}><ReviewDecisionPanel runId="run" candidate={candidate} compliance={report} /></QueryClientProvider>)
}

afterEach(() => { vi.restoreAllMocks() })

describe('review decision', () => {
  it('submits the selection reason alongside the version displayed to the reviewer', async () => {
    const submit = vi.spyOn(api, 'submitReview').mockResolvedValue({})
    renderPanel()
    fireEvent.change(screen.getByLabelText('选稿理由'), { target: { value: '符合书桌场景' } })
    fireEvent.click(screen.getByRole('button', { name: '批准选中稿' }))
    await waitFor(() => expect(submit).toHaveBeenCalledWith('run', {
      decision: 'approved', selected_candidate_id: 'desk-candidate', selected_content_version_id: 'version-3', selection_reason: '符合书桌场景',
    }))
  })

  it('offers the reproducible example in offline mode and submits it as a change request', async () => {
    vi.spyOn(api, 'demoContext').mockResolvedValue({ enabled: true, mode: 'fake' })
    const submit = vi.spyOn(api, 'submitReview').mockResolvedValue({})
    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: '要求修改' }))
    fireEvent.click(await screen.findByRole('button', { name: '填入离线示例' }))
    expect(screen.getByLabelText('定向修改要求')).toHaveValue('请补充虚构演示标识，并说明资料不足时需补充证据。')
    fireEvent.click(screen.getByRole('button', { name: '提交修改要求' }))
    await waitFor(() => expect(submit).toHaveBeenCalledWith('run', {
      decision: 'request_changes', selected_candidate_id: 'desk-candidate', selected_content_version_id: 'version-3',
      change_request: '请补充虚构演示标识，并说明资料不足时需补充证据。',
    }))
  })

  it('includes the selection reason, the edited body and its source version on edit approval', async () => {
    const submit = vi.spyOn(api, 'submitReview').mockResolvedValue({})
    renderPanel()
    fireEvent.click(screen.getByRole('button', { name: '编辑后批准' }))
    fireEvent.change(screen.getByLabelText('编辑正文'), { target: { value: '已核实纸笔记录场景。' } })
    fireEvent.change(screen.getByLabelText('选稿理由'), { target: { value: '修订稿列出证据来源。' } })
    fireEvent.click(screen.getByRole('button', { name: '保存新版本并重新检查' }))
    await waitFor(() => expect(submit).toHaveBeenCalledWith('run', {
      decision: 'approved_with_edit', selected_candidate_id: 'desk-candidate', selected_content_version_id: 'version-3',
      edited_content: { ...candidate.payload, body: '已核实纸笔记录场景。' }, selection_reason: '修订稿列出证据来源。',
    }))
  })

  it('disables direct approval if semantic review failed', () => {
    renderPanel({ ...passing, semantic_pass: false })
    expect(screen.getByRole('button', { name: '批准选中稿' })).toBeDisabled()
  })
})
