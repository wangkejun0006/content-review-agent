import { diffChars, diffLines } from 'diff'
import { useMemo } from 'react'
import type { ReviewHistoryEntry, ReviewVersion } from '../types'
import { Card } from './ui'

const decisionLabels = {
  approved: '批准选中稿',
  approved_with_edit: '编辑后批准',
  request_changes: '要求修改',
  rejected: '全部拒绝',
}

const outcomeLabels = {
  approved: '已批准',
  rechecked: '已完成复审',
  blocked: '复审未通过',
  rejected: '已拒绝',
}

function BodyComparison({ before, after }: { before: ReviewVersion; after: ReviewVersion }) {
  const { changes, note } = useMemo(() => {
    if (before.body === after.body) return { changes: null, note: '两版正文相同。' }
    // Bound detailed comparisons so one heavily rewritten draft cannot stall the page.
    const budget = { maxEditLength: 1024, timeout: 35 }
    const characters = diffChars(before.body, after.body, budget)
    if (characters) return { changes: characters, note: '' }
    const lines = diffLines(before.body, after.body, budget)
    return { changes: lines, note: lines ? '改动较多，按行标示增删。' : '改动较多，请对照两版全文。' }
  }, [before.body, after.body])

  return (
    <>
      <div className="mt-4 grid gap-3 md:grid-cols-2">
        <section aria-label="返工前正文" className="min-w-0 rounded-xl border border-slate-200 p-3">
          <h4 className="text-xs font-bold text-slate-600">返工前正文 <span className="font-mono">V{before.version}</span></h4>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{changes ? changes.filter(part => !part.added).map((part, i) =>
            part.removed ? <del key={i} className="bg-rose-100 text-rose-900">{part.value}</del> : part.value,
          ) : before.body}</p>
        </section>
        <section aria-label="返工后正文" className="min-w-0 rounded-xl border border-emerald-200 p-3">
          <h4 className="text-xs font-bold text-emerald-800">返工后正文 <span className="font-mono">V{after.version}</span></h4>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">{changes ? changes.filter(part => !part.removed).map((part, i) =>
            part.added ? <ins key={i} className="bg-emerald-100 text-emerald-950">{part.value}</ins> : part.value,
          ) : after.body}</p>
        </section>
      </div>
      {note && <p className="mt-2 text-xs text-slate-600">{note}</p>}
    </>
  )
}

function ReviewRecord({ entry }: { entry: ReviewHistoryEntry }) {
  const source = entry.source_version
  const result = entry.result_version
  const approval = entry.decision === 'approved' || entry.decision === 'approved_with_edit'
  const comparison = entry.decision === 'request_changes' || entry.decision === 'approved_with_edit'
  return (
    <article aria-label={decisionLabels[entry.decision]} className="border-t border-slate-100 py-4 first:border-0">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-bold text-graphite">{decisionLabels[entry.decision]} {entry.route_key && <span className="ml-1 text-xs font-medium text-slate-500">{entry.route_key}</span>}</h3>
        <time dateTime={entry.created_at} className="text-xs text-slate-500">{new Date(entry.created_at).toLocaleString('zh-CN')}</time>
      </header>
      <dl className="mt-3 grid grid-cols-[auto_1fr] items-baseline gap-x-4 gap-y-1 text-sm">
        <dt className="text-slate-500">复审结果</dt>
        <dd className="font-semibold">{entry.outcome ? outcomeLabels[entry.outcome] : '暂无结果记录'}</dd>
        {entry.outcome === 'approved' && result && (<>
          <dt className="text-slate-500">获批版本</dt><dd>V{result.version} · {result.title}</dd>
        </>)}
        {entry.decision === 'approved' && entry.outcome !== 'approved' && source && (<>
          <dt className="text-slate-500">送审版本</dt><dd>V{source.version} · {source.title}</dd>
        </>)}
        {approval && (<>
          <dt className="text-slate-500">选稿理由</dt><dd className="whitespace-pre-wrap break-words">{entry.selection_reason || '未记录'}</dd>
        </>)}
        {entry.decision === 'request_changes' && (<>
          <dt className="text-slate-500">修改要求</dt><dd className="whitespace-pre-wrap break-words">{entry.change_request || '未记录'}</dd>
        </>)}
        {comparison && result?.compliance && (<>
          <dt className="text-slate-500">合规检查</dt>
          <dd>{result.compliance.has_blockers || !result.compliance.semantic_pass ? '未通过' : '通过'} · {result.compliance.summary}</dd>
        </>)}
      </dl>
      {comparison && source && result && <BodyComparison before={source} after={result} />}
      {comparison && (!source || !result) && (
        <p className="mt-3 text-xs text-slate-500">{source ? `原稿 V${source.version} · ${source.title}。暂无关联的返工版本。` : '原稿版本记录缺失，暂无法对照。'}</p>
      )}
    </article>
  )
}

export function ReviewHistory({ entries }: { entries: ReviewHistoryEntry[] }) {
  return (
    <Card aria-label="审核记录" className="mt-6 p-5">
      <h2 className="text-lg font-bold text-graphite">审核记录</h2>
      {[...entries].reverse().map((entry) => <ReviewRecord key={entry.id} entry={entry} />)}
    </Card>
  )
}
