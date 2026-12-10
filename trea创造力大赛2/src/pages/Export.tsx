import { Link, useParams } from 'react-router-dom'
import { useActivityBundle, useExportRows } from '@/hooks/useDataSource'
import type { ExportRow, SubmissionStatus, SubmissionCell } from '@/lib/dataTypes'
import { formatDue } from '@/lib/format'

function BackIcon() {
  return (
    <svg className="od-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" />
    </svg>
  )
}

function statusText(status: SubmissionStatus | null): string {
  if (status === 'approved') return '已通过'
  if (status === 'submitted') return '已提交'
  if (status === 'rejected') return '已退回'
  if (status === 'draft') return '草稿'
  return '未交'
}

function statusClass(status: SubmissionStatus | null): string {
  if (status === 'approved' || status === 'submitted') return 'text-done'
  if (status === 'rejected') return 'text-late'
  return 'text-muted'
}

function collectLabels(rows: ExportRow[]): string[] {
  const labels: string[] = []
  for (const row of rows) {
    for (const cell of row.cells) {
      if (!labels.includes(cell.label)) labels.push(cell.label)
    }
  }
  return labels
}

function cellFor(row: ExportRow, label: string): SubmissionCell | undefined {
  return row.cells.find((cell) => cell.label === label)
}

function csvEscape(value: string): string {
  return `"${value.replace(/"/g, '""')}"`
}

function buildCsv(rows: ExportRow[], labels: string[]): string {
  const header = ['编号', '任务', '负责人', '截止', ...labels]
  const lines = [header.map(csvEscape).join(',')]

  for (const row of rows) {
    const values = [
      `#A-${String(row.seq).padStart(2, '0')}`,
      row.title,
      row.assigneeName ?? '',
      formatDue(row.dueAt),
      ...labels.map((label) => cellFor(row, label)?.value ?? ''),
    ]
    lines.push(values.map(csvEscape).join(','))
  }

  return `\ufeff${lines.join('\r\n')}`
}

function downloadCsv(rows: ExportRow[], labels: string[], title: string): void {
  const csv = buildCsv(rows, labels)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${title.replace(/[\\/:*?"<>|]/g, '-') || '派活'}-汇总.csv`
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

export default function Export() {
  const { id } = useParams<{ id: string }>()
  const bundleQuery = useActivityBundle(id)
  const exportQuery = useExportRows(id)

  const rows = exportQuery.data ?? []
  const labels = collectLabels(rows)
  const loading = bundleQuery.isLoading || exportQuery.isLoading
  const error = bundleQuery.isError || exportQuery.isError
  const activityTitle = bundleQuery.data ? bundleQuery.data.activity.title : '派活'

  return (
    <section className="screen" id="screen-export" aria-label="汇总导出">
      <div className="scr-body">
        <div className="page-col">
          <header className="scr-head">
            <div className="head-top">
              <Link to={`/a/${id ?? ''}/info`} className="icon-btn" aria-label="返回活动详情">
                <BackIcon />
              </Link>
              <span className="crumb">汇总导出</span>
            </div>
            <h1 className="h1">汇总导出</h1>
            {rows.length > 0 ? <p className="small muted tabular">共 {rows.length} 项任务</p> : null}
          </header>
          <div className="rule" />

          {loading ? (
            <div className="empty">
              <p>正在读取导出数据…</p>
            </div>
          ) : null}

          {error ? (
            <div className="empty">
              <p>读不到数据，稍后重试</p>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  void exportQuery.refetch()
                  void bundleQuery.refetch()
                }}
              >
                重试
              </button>
            </div>
          ) : null}

          {!loading && !error && rows.length === 0 ? (
            <div className="empty">
              <p>暂无可导出的提交</p>
              <Link to={`/a/${id ?? ''}/info`} className="btn btn-primary">
                返回详情
              </Link>
            </div>
          ) : null}

          {!loading && !error && rows.length > 0 ? (
            <div className="export-sec overflow-x-auto">
              <table className="min-w-full border-collapse text-[13px]">
                <thead>
                  <tr>
                    <th className="whitespace-nowrap border-b border-line px-3 py-2 text-left font-normal text-muted">
                      编号
                    </th>
                    <th className="whitespace-nowrap border-b border-line px-3 py-2 text-left font-normal text-muted">
                      任务
                    </th>
                    <th className="whitespace-nowrap border-b border-line px-3 py-2 text-left font-normal text-muted">
                      负责人
                    </th>
                    <th className="whitespace-nowrap border-b border-line px-3 py-2 text-left font-normal text-muted">
                      截止
                    </th>
                    {labels.map((label) => (
                      <th
                        key={label}
                        className="whitespace-nowrap border-b border-line px-3 py-2 text-left font-normal text-muted"
                      >
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={`${row.seq}-${row.title}`}>
                      <td className="whitespace-nowrap border-b border-line px-3 py-2 tabular text-muted">
                        #A-{String(row.seq).padStart(2, '0')}
                      </td>
                      <td className="border-b border-line px-3 py-2 text-ink">{row.title}</td>
                      <td className="whitespace-nowrap border-b border-line px-3 py-2 text-ink-soft">
                        {row.assigneeName ?? '——'}
                      </td>
                      <td className="whitespace-nowrap border-b border-line px-3 py-2 tabular text-ink-soft">
                        {formatDue(row.dueAt)}
                      </td>
                      {labels.map((label) => {
                        const cell = cellFor(row, label)
                        return (
                          <td key={label} className="border-b border-line px-3 py-2 align-top">
                            <span className={cell ? statusClass(cell.status) : 'text-muted'}>
                              {cell?.value ?? '——'}
                            </span>
                            <span className={`ml-2 text-[11px] ${statusClass(cell?.status ?? null)}`}>
                              {statusText(cell?.status ?? null)}
                            </span>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </div>

      {!loading && !error && rows.length > 0 ? (
        <footer className="action-bar">
          <div className="action-inner">
            <button
              type="button"
              className="btn btn-primary od-fill"
              onClick={() => downloadCsv(rows, labels, activityTitle)}
            >
              导出 CSV
            </button>
            <Link to={`/a/${id ?? ''}/info`} className="btn btn-ghost">
              返回详情
            </Link>
          </div>
        </footer>
      ) : null}
    </section>
  )
}
