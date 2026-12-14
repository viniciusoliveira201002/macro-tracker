// Tooltip único para todos os gráficos. `rows` recebe o payload do Recharts e
// devolve [{ label, value, color }]; a cor marca a identidade, o texto fica neutro.
export function ChartTooltip({ active, payload, title, rows }) {
  if (!active || !payload?.length) return null
  const datum = payload[0].payload
  const items = rows
    ? rows(datum, payload)
    : payload.map((item) => ({ label: item.name, value: item.value, color: item.color }))

  return (
    <div className="rounded-lg border border-zinc-700 bg-zinc-950/95 px-3 py-2 text-xs shadow-lg">
      <p className="mb-1 font-medium text-zinc-200">{title ? title(datum) : datum.label}</p>
      <ul className="space-y-0.5">
        {items.map((item) => (
          <li key={item.label} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-zinc-400">
              {item.color && (
                <span
                  aria-hidden
                  className="inline-block h-2 w-2 rounded-sm"
                  style={{ background: item.color }}
                />
              )}
              {item.label}
            </span>
            <span className="tabular-nums text-zinc-100">{item.value}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function LegendRow({ items }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-zinc-400">
      {items.map((item) => (
        <li key={item.label} className="flex items-center gap-1.5">
          <span
            aria-hidden
            className={item.dashed ? 'inline-block w-4 border-t-2 border-dashed' : 'inline-block h-2.5 w-2.5 rounded-sm'}
            style={item.dashed ? { borderColor: item.color } : { background: item.color }}
          />
          {item.label}
        </li>
      ))}
    </ul>
  )
}

export function ChartPanel({ title, description, actions, children, className = '' }) {
  return (
    <section className={`bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{title}</h3>
          {description && <p className="text-xs text-zinc-500 mt-1">{description}</p>}
        </div>
        {actions}
      </div>
      {children}
    </section>
  )
}

export function EmptyChart({ children, height = 260 }) {
  return (
    <div
      className="flex items-center justify-center rounded-lg border border-dashed border-zinc-800 px-6 text-center text-sm text-zinc-500"
      style={{ height }}
    >
      {children}
    </div>
  )
}

export function StatTile({ label, value, detail, tone }) {
  const toneClass =
    tone === 'good' ? 'text-emerald-400' : tone === 'bad' ? 'text-rose-400' : 'text-zinc-500'
  return (
    <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4">
      <p className="text-xs text-zinc-500">{label}</p>
      <p className="text-2xl font-bold mt-1">{value}</p>
      {detail && <p className={`text-xs mt-1 ${toneClass}`}>{detail}</p>}
    </div>
  )
}

export function SegmentedControl({ options, value, onChange, label }) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex flex-wrap gap-1 bg-zinc-950 border border-zinc-800 rounded-lg p-1"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          onClick={() => onChange(option.value)}
          className={`px-2.5 py-1 rounded-md text-xs transition ${
            value === option.value ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export function SectionHeading({ icon: Icon, title, description }) {
  return (
    <div className="flex items-start gap-2 pt-2">
      {Icon && <Icon className="w-5 h-5 text-zinc-400 mt-0.5" />}
      <div>
        <h2 className="text-lg font-semibold">{title}</h2>
        {description && <p className="text-xs text-zinc-500 mt-0.5">{description}</p>}
      </div>
    </div>
  )
}
