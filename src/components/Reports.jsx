import { useState } from 'react'
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { Check, ClipboardCopy, FileDown, FileJson, FileSpreadsheet, FileText, Printer } from 'lucide-react'
import { fetchPeriodData } from '../lib/periodData'
import { getTodayISO } from '../utils/macros'
import { shiftDate } from '../utils/training'
import {
  buildReport,
  buildReportCsv,
  buildReportFileName,
  buildReportTables,
  buildSummaryLines,
  formatCell,
  formatDateBR,
  reportSections,
} from '../utils/reports'

// O documento do relatório é claro (como papel) na tela e na impressão; por
// isso usa os tons da paleta para fundo claro.
const printColors = { bar: '#257de0', grid: '#e7e7e7', axis: '#c2c2c2', tick: '#666666' }

function monthBounds(offset) {
  const today = getTodayISO()
  const [year, month] = today.split('-').map(Number)
  const first = new Date(Date.UTC(year, month - 1 + offset, 1)).toISOString().slice(0, 10)
  const last = new Date(Date.UTC(year, month + offset, 0)).toISOString().slice(0, 10)
  return { start: first, end: offset === 0 ? today : last }
}

const periodPresets = [
  { value: '7', label: 'Últimos 7 dias', range: () => ({ start: shiftDate(getTodayISO(), -6), end: getTodayISO() }) },
  { value: '30', label: 'Últimos 30 dias', range: () => ({ start: shiftDate(getTodayISO(), -29), end: getTodayISO() }) },
  { value: '90', label: 'Últimos 90 dias', range: () => ({ start: shiftDate(getTodayISO(), -89), end: getTodayISO() }) },
  { value: 'month', label: 'Este mês', range: () => monthBounds(0) },
  { value: 'previous-month', label: 'Mês anterior', range: () => monthBounds(-1) },
  { value: 'custom', label: 'Personalizado' },
]

function downloadFile(content, fileName, type) {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function KeyFigure({ label, value, detail }) {
  return (
    <div className="border border-zinc-200 rounded-lg p-3 break-inside-avoid">
      <p className="text-[11px] text-zinc-500">{label}</p>
      <p className="text-lg font-semibold text-zinc-900">{value}</p>
      {detail && <p className="text-[11px] text-zinc-500">{detail}</p>}
    </div>
  )
}

function ReportTable({ table }) {
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold text-zinc-900 break-after-avoid">{table.title}</h4>
      {table.rows.length === 0 ? (
        <p className="text-xs text-zinc-500">Sem registros no período.</p>
      ) : (
        <div className="overflow-x-auto print:overflow-visible">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-zinc-300 text-zinc-600">
                {table.columns.map((column) => (
                  <th
                    key={column.key}
                    className={`py-1.5 px-2 print:px-1 font-medium whitespace-nowrap ${column.type && column.type !== 'date' ? 'text-right' : 'text-left'}`}
                  >
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="tabular-nums text-zinc-800">
              {table.rows.map((row, index) => (
                <tr key={row.id || row.key || row.date || row.weekStart || row.label || index} className="border-b border-zinc-100 break-inside-avoid">
                  {table.columns.map((column) => (
                    <td
                      key={column.key}
                      className={`py-1.5 px-2 print:px-1 ${column.type && column.type !== 'date' ? 'text-right' : 'text-left'} ${column.type === 'date' ? 'whitespace-nowrap' : ''}`}
                    >
                      {formatCell(row[column.key], column.type)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function ReportDocument({ report }) {
  const tables = buildReportTables(report)
  const summary = buildSummaryLines(report)
  const fmt = formatCell

  return (
    <article id="report-document" className="bg-white text-zinc-900 rounded-xl p-6 sm:p-8 space-y-6 shadow-sm print:shadow-none print:rounded-none print:p-0">
      <header className="border-b border-zinc-200 pb-4">
        <p className="text-xs uppercase tracking-wider text-zinc-500">Relatório de acompanhamento</p>
        <h2 className="text-xl font-bold mt-1">
          {formatDateBR(report.period.startDate)} a {formatDateBR(report.period.endDate)}
        </h2>
        <p className="text-xs text-zinc-500 mt-1">
          {report.period.days} dias · gerado em {new Date(report.generatedAt).toLocaleString('pt-BR')}
        </p>
      </header>

      <section className="space-y-3">
        <h3 className="font-semibold">Resumo</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {report.training && (
            <>
              <KeyFigure label="Dias treinados" value={report.training.trainingDays} detail={`${fmt(report.training.trainingDaysPerWeek, 'dec1')} por semana`} />
              <KeyFigure label="Séries" value={fmt(report.training.totalSets, 'int')} detail={`${fmt(report.training.setsPerWeek, 'dec1')} por semana`} />
              <KeyFigure label="Volume total" value={`${fmt(report.training.volumeKg, 'int')} kg`} detail={`${report.training.records.length} recordes`} />
            </>
          )}
          {report.nutrition && (
            <KeyFigure
              label="Proteína média"
              value={report.nutrition.averageProteinPerKg == null ? '—' : `${fmt(report.nutrition.averageProteinPerKg, 'dec2')} g/kg`}
              detail={`${fmt(report.nutrition.averageCalories, 'int')} kcal/dia`}
            />
          )}
        </div>
        <ul className="list-disc pl-5 space-y-1 text-sm text-zinc-700">
          {summary.slice(1).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      {report.training && report.training.weekly.some((week) => week.sets > 0) && (
        <section className="space-y-2 break-inside-avoid">
          <h4 className="text-sm font-semibold">Séries por semana</h4>
          <ResponsiveContainer width="100%" height={180}>
            <BarChart data={report.training.weekly} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <CartesianGrid stroke={printColors.grid} vertical={false} />
              <XAxis dataKey="label" stroke={printColors.axis} tick={{ fontSize: 10, fill: printColors.tick }} tickLine={false} />
              <YAxis stroke={printColors.axis} tick={{ fontSize: 10, fill: printColors.tick }} tickLine={false} width={32} allowDecimals={false} />
              <Bar
                dataKey="sets"
                fill={printColors.bar}
                radius={[4, 4, 0, 0]}
                maxBarSize={40}
                isAnimationActive={false}
                label={{ position: 'top', fontSize: 10, fill: printColors.tick }}
              />
            </BarChart>
          </ResponsiveContainer>
        </section>
      )}

      {reportSections
        .filter((section) => report[section.key])
        .map((section) => (
          <section key={section.key} className="space-y-4">
            <h3 className="font-semibold border-b border-zinc-200 pb-1">{section.label}</h3>
            {tables
              .filter((table) => table.section === section.key)
              .map((table) => (
                <ReportTable key={table.id} table={table} />
              ))}
          </section>
        ))}

      <footer className="border-t border-zinc-200 pt-3 text-[11px] text-zinc-500 space-y-1">
        <p>1RM estimado pela fórmula de Epley (carga × (1 + reps/30)). Volume = séries × repetições × carga.</p>
        <p>Faixas de referência (10–20 séries semanais por grupo; 1,6–2,2 g/kg de proteína) são estimativas gerais, não recomendações clínicas.</p>
      </footer>
    </article>
  )
}

export default function Reports() {
  const [presetKey, setPresetKey] = useState('30')
  const [customRange, setCustomRange] = useState(() => ({
    start: shiftDate(getTodayISO(), -29),
    end: getTodayISO(),
  }))
  const [sections, setSections] = useState(reportSections.map(({ key }) => key))
  const [report, setReport] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  const preset = periodPresets.find((option) => option.value === presetKey)
  const range = preset.range ? preset.range() : customRange
  const rangeInvalid = !range.start || !range.end || range.start > range.end

  function toggleSection(key) {
    setSections((current) =>
      current.includes(key) ? current.filter((item) => item !== key) : [...current, key]
    )
  }

  async function handleGenerate(event) {
    event.preventDefault()
    setLoading(true)
    setError('')
    setCopied(false)
    try {
      const data = await fetchPeriodData(range.start, range.end)
      setReport(buildReport(data, { sections: reportSections.map(({ key }) => key).filter((key) => sections.includes(key)) }))
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleCopySummary() {
    try {
      await navigator.clipboard.writeText(buildSummaryLines(report).join('\n'))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Não foi possível copiar para a área de transferência.')
    }
  }

  const exportButtonClass =
    'flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-sm px-3 py-1.5 rounded-lg transition'

  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <h1 className="text-xl font-bold flex items-center gap-2">
          <FileText className="w-5 h-5 text-zinc-400" />
          Relatórios
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Gere um resumo do período e exporte em PDF, CSV (Excel) ou JSON.
        </p>
      </div>

      <form onSubmit={handleGenerate} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-4 print:hidden">
        <fieldset className="space-y-2">
          <legend className="text-xs text-zinc-400 mb-2">Período</legend>
          <div className="flex flex-wrap gap-2">
            {periodPresets.map((option) => (
              <label
                key={option.value}
                className={`cursor-pointer text-sm px-3 py-1.5 rounded-lg border transition ${
                  presetKey === option.value
                    ? 'border-emerald-600 bg-emerald-950/40 text-white'
                    : 'border-zinc-700 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <input
                  type="radio"
                  name="report-period"
                  value={option.value}
                  checked={presetKey === option.value}
                  onChange={() => setPresetKey(option.value)}
                  className="sr-only"
                />
                {option.label}
              </label>
            ))}
          </div>
          {presetKey === 'custom' ? (
            <div className="flex flex-wrap gap-3 pt-1">
              <label className="space-y-1">
                <span className="block text-xs text-zinc-400">De</span>
                <input
                  type="date"
                  value={customRange.start}
                  max={customRange.end || undefined}
                  onChange={(event) => setCustomRange((current) => ({ ...current, start: event.target.value }))}
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm"
                />
              </label>
              <label className="space-y-1">
                <span className="block text-xs text-zinc-400">Até</span>
                <input
                  type="date"
                  value={customRange.end}
                  min={customRange.start || undefined}
                  onChange={(event) => setCustomRange((current) => ({ ...current, end: event.target.value }))}
                  className="bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-1.5 text-sm"
                />
              </label>
            </div>
          ) : (
            <p className="text-xs text-zinc-500">
              {formatDateBR(range.start)} a {formatDateBR(range.end)}
            </p>
          )}
        </fieldset>

        <fieldset>
          <legend className="text-xs text-zinc-400 mb-2">Seções</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {reportSections.map((section) => (
              <label key={section.key} className="flex items-center gap-2 text-sm text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={sections.includes(section.key)}
                  onChange={() => toggleSection(section.key)}
                  className="accent-emerald-600"
                />
                {section.label}
              </label>
            ))}
          </div>
        </fieldset>

        <button
          type="submit"
          disabled={loading || rangeInvalid || sections.length === 0}
          className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          {loading ? 'Gerando...' : 'Gerar relatório'}
        </button>
        {rangeInvalid && <p className="text-xs text-amber-400">A data inicial precisa ser anterior à final.</p>}
      </form>

      {error && <p role="alert" className="bg-rose-950/60 border border-rose-900 rounded-lg p-3 text-sm text-rose-300 print:hidden">{error}</p>}

      {report && (
        <>
          <div className="flex flex-wrap items-center gap-2 print:hidden">
            <span className="text-xs text-zinc-500 mr-1 flex items-center gap-1">
              <FileDown className="w-4 h-4" />
              Exportar:
            </span>
            <button type="button" onClick={() => window.print()} className={exportButtonClass} title="Abre a impressão; escolha “Salvar como PDF”">
              <Printer className="w-4 h-4" />
              PDF / Imprimir
            </button>
            <button
              type="button"
              onClick={() => downloadFile(buildReportCsv(report), buildReportFileName(report, 'csv'), 'text/csv;charset=utf-8')}
              className={exportButtonClass}
            >
              <FileSpreadsheet className="w-4 h-4" />
              CSV (Excel)
            </button>
            <button
              type="button"
              onClick={() =>
                downloadFile(JSON.stringify(report, null, 2), buildReportFileName(report, 'json'), 'application/json')
              }
              className={exportButtonClass}
            >
              <FileJson className="w-4 h-4" />
              JSON
            </button>
            <button type="button" onClick={handleCopySummary} className={exportButtonClass}>
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <ClipboardCopy className="w-4 h-4" />}
              {copied ? 'Copiado' : 'Copiar resumo'}
            </button>
          </div>
          <ReportDocument report={report} />
        </>
      )}
    </div>
  )
}
