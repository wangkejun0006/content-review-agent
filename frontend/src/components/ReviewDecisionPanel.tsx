import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, CheckCircle2, MessageSquareText, RotateCcw, Sparkles, XCircle } from 'lucide-react'
import { useState } from 'react'
import { api } from '../lib/api'
import type { ComplianceReport, ContentCandidate, ReviewHistoryEntry } from '../types'
import { Button, Card, TextAreaField } from './ui'

const offlineExample = '请补充虚构演示标识，并说明资料不足时需补充证据。'

export function ReviewDecisionPanel({ runId, candidate, compliance }: {
  runId: string
  candidate: ContentCandidate
  compliance?: ComplianceReport
}) {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<'none' | 'changes' | 'edit'>('none')
  const [changeRequest, setChangeRequest] = useState('')
  const [selectionReason, setSelectionReason] = useState('')
  const [editedBody, setEditedBody] = useState(candidate.payload.body)
  const demoQuery = useQuery({
    queryKey: ['demo-context'],
    queryFn: api.demoContext,
    enabled: mode === 'changes',
    retry: false,
  })
  const offlineDemo = demoQuery.data?.enabled && demoQuery.data.mode === 'fake'
  const review = useMutation({
    mutationFn: (decision: ReviewHistoryEntry['decision']) => {
      const payload: Record<string, unknown> = { decision }
      if (decision !== 'rejected') {
        payload.selected_candidate_id = candidate.id
        payload.selected_content_version_id = candidate.content_version_id
      }
      if (decision === 'request_changes') payload.change_request = changeRequest
      if (decision === 'approved_with_edit') payload.edited_content = { ...candidate.payload, body: editedBody }
      if ((decision === 'approved' || decision === 'approved_with_edit') && selectionReason.trim()) {
        payload.selection_reason = selectionReason.trim()
      }
      return api.submitReview(runId, payload)
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['run', runId] }),
  })
  const canApprove = compliance && !compliance.has_blockers && compliance.semantic_pass

  return (
    <Card aria-label="人工审核决策" className="mt-6 border-brand-100 p-5 shadow-lift">
      <div className="flex items-center gap-2 font-bold text-graphite"><MessageSquareText className="h-5 w-5 text-brand-600" /><h2>人工审核决策</h2></div>
      <p className="mt-2 text-sm text-slate-600">当前选择 · {candidate.payload.recommended_title} · V{candidate.current_version}</p>
      {review.isSuccess ? <p role="status" className="mt-4 rounded-xl bg-brand-50 p-3 text-sm text-brand-800">审核决定已提交，正在等待处理。</p> : (
        <>
          {mode !== 'changes' && (
            <TextAreaField label="选稿理由" maxLength={4000} rows={2} className="mt-4 [&_textarea]:min-h-16"
              placeholder="这份稿件为什么适合本次 Brief？" value={selectionReason} onChange={(event) => setSelectionReason(event.target.value)} />
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="danger" disabled={review.isPending} onClick={() => review.mutate('rejected')}><XCircle className="h-4 w-4" />全部拒绝</Button>
            <Button variant="secondary" disabled={review.isPending} aria-pressed={mode === 'changes'} onClick={() => setMode(mode === 'changes' ? 'none' : 'changes')}><RotateCcw className="h-4 w-4" />要求修改</Button>
            <Button variant="secondary" disabled={review.isPending} aria-pressed={mode === 'edit'} onClick={() => setMode(mode === 'edit' ? 'none' : 'edit')}><Sparkles className="h-4 w-4" />编辑后批准</Button>
            {mode === 'none' && <Button disabled={!canApprove} loading={review.isPending} onClick={() => review.mutate('approved')}><CheckCircle2 className="h-4 w-4" />批准选中稿</Button>}
          </div>
          {!canApprove && mode === 'none' && <p className="mt-2 text-xs text-slate-600">{compliance ? '当前版本未通过合规检查，无法直接批准。' : '等待当前版本的合规报告。'}</p>}
          {mode === 'changes' && (
            <div className="mt-4 border-t border-slate-100 pt-4">
              <TextAreaField label="定向修改要求" maxLength={4000} value={changeRequest} onChange={(event) => setChangeRequest(event.target.value)} />
              {offlineDemo && <div className="mt-2 flex flex-wrap items-center gap-3">
                <Button variant="secondary" onClick={() => setChangeRequest(offlineExample)}>填入离线示例</Button>
                <p className="text-xs text-slate-600">此示例会在正文补上“【虚构演示】”和补证说明。其他改写可使用“编辑后批准”。</p>
              </div>}
              <div className="mt-3 flex justify-end"><Button disabled={!changeRequest.trim()} loading={review.isPending} onClick={() => review.mutate('request_changes')}>提交修改要求</Button></div>
            </div>
          )}
          {mode === 'edit' && (
            <div className="mt-4 border-t border-slate-100 pt-4">
              <TextAreaField label="编辑正文" hint="保存后将创建新版本，重新检查合规并评分。" value={editedBody} onChange={(event) => setEditedBody(event.target.value)} />
              <div className="mt-3 flex justify-end"><Button disabled={!editedBody.trim()} loading={review.isPending} onClick={() => review.mutate('approved_with_edit')}>保存新版本并重新检查</Button></div>
            </div>
          )}
          {review.error && <div role="alert" className="mt-4 flex gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"><AlertTriangle className="h-4 w-4" />{review.error.message}</div>}
        </>
      )}
    </Card>
  )
}
