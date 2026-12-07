import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { ReviewHistoryEntry, ReviewVersion } from '../types'
import { ReviewHistory } from './ReviewHistory'

const original: ReviewVersion = { id: 'v1', version: 1, title: '书桌笔记', body: '开头。原来的一句。结尾。', compliance: null }
const edited: ReviewVersion = { ...original, id: 'v2', version: 2, body: '开头。补充证据。结尾。' }
const entry: ReviewHistoryEntry = {
  id: 'review-edit', created_at: '2026-12-07T09:00:00Z', decision: 'approved_with_edit',
  selected_candidate_id: 'candidate', route_key: 'desk-notes', outcome: 'approved',
  selection_reason: '清楚说明资料边界', change_request: null, source_version: original, result_version: edited,
}

describe('review history', () => {
  it('shows the approved edit with its actual result version and both complete texts', () => {
    render(<ReviewHistory entries={[entry]} />)
    expect(screen.getByText('V2 · 书桌笔记')).toBeInTheDocument()
    expect(screen.getByText('清楚说明资料边界')).toBeInTheDocument()
    const oldText = screen.getByRole('region', { name: '返工前正文' })
    const newText = screen.getByRole('region', { name: '返工后正文' })
    expect(oldText).toHaveTextContent(original.body)
    expect(newText).toHaveTextContent(edited.body)
    expect(within(oldText).getByRole('deletion')).toHaveTextContent('原来的一句')
    expect(within(newText).getByRole('insertion')).toHaveTextContent('补充证据')
  })

  it('handles missing historical fields without presenting a source version as approved', () => {
    render(<ReviewHistory entries={[{ ...entry, result_version: null, outcome: null, selection_reason: null }]} />)
    expect(screen.getByText('未记录')).toBeInTheDocument()
    expect(screen.getByText('暂无结果记录')).toBeInTheDocument()
    expect(screen.queryByText('获批版本')).not.toBeInTheDocument()
    expect(screen.getByText(/原稿 V1/)).toBeInTheDocument()
  })

  it('marks two separate Chinese edits and leaves the unchanged middle passage unmarked', () => {
    const middle = '。书桌上放着一份纸质说明。'
    const before = { ...original, body: `红笔${middle}放在左边。` }
    const after = { ...edited, body: `蓝笔${middle}放在右边。` }
    render(<ReviewHistory entries={[{ ...entry, source_version: before, result_version: after }]} />)
    const left = screen.getByRole('region', { name: '返工前正文' })
    const right = screen.getByRole('region', { name: '返工后正文' })
    expect(left).toHaveTextContent(before.body)
    expect(right).toHaveTextContent(after.body)
    expect(within(left).getAllByRole('deletion').map(mark => mark.textContent)).toEqual(['红', '左'])
    expect(within(right).getAllByRole('insertion').map(mark => mark.textContent)).toEqual(['蓝', '右'])
  })

  it('preserves a blocked edit and explains when a new version has the same body', () => {
    render(<ReviewHistory entries={[{ ...entry, outcome: 'blocked', result_version:
      { ...edited, body: original.body, compliance: { has_blockers: true, semantic_pass: false, summary: '出现无依据的承诺' } },
    }]} />)
    expect(screen.getByText('复审未通过')).toBeInTheDocument()
    expect(screen.getByText(/出现无依据的承诺/)).toBeInTheDocument()
    expect(screen.getByText('两版正文相同。')).toBeInTheDocument()
    expect(screen.queryByText('获批版本')).not.toBeInTheDocument()
  })
})
