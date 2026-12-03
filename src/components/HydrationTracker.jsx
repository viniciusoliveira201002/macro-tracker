import { useCallback, useEffect, useMemo, useState } from 'react'
import { Droplets, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'

const quickAmounts = [250, 500, 750, 1000]

export default function HydrationTracker({ selectedDate, onOpenMeasurements }) {
  const [entries, setEntries] = useState([])
  const [waterGoalMl, setWaterGoalMl] = useState(5000)
  const [customAmount, setCustomAmount] = useState('250')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const totalMl = useMemo(
    () => entries.reduce((sum, entry) => sum + Number(entry.amount_ml), 0),
    [entries]
  )
  const progress = waterGoalMl > 0 ? Math.min((totalMl / waterGoalMl) * 100, 100) : 0

  const loadData = useCallback(async () => {
    const [profileResult, waterResult] = await Promise.all([
      supabase.from('body_profiles').select('water_goal_ml').maybeSingle(),
      supabase
        .from('water_logs')
        .select('id, amount_ml, created_at')
        .eq('log_date', selectedDate)
        .order('created_at', { ascending: true }),
    ])

    if (profileResult.error || waterResult.error) {
      setError(profileResult.error?.message || waterResult.error?.message)
    } else {
      setWaterGoalMl(Number(profileResult.data?.water_goal_ml || 5000))
      setEntries(waterResult.data || [])
      setError('')
    }
    // This state update follows the completed asynchronous requests.
    setLoading(false)
  }, [selectedDate])

  useEffect(() => {
    loadData()
  }, [loadData])

  async function addWater(amount) {
    const amountMl = Number(amount)
    if (!Number.isInteger(amountMl) || amountMl < 1 || amountMl > 10000) {
      setError('Informe uma quantidade entre 1 e 10.000 ml.')
      return
    }

    setSaving(true)
    setError('')
    const { data, error: insertError } = await supabase
      .from('water_logs')
      .insert({ log_date: selectedDate, amount_ml: amountMl })
      .select('id, amount_ml, created_at')
      .single()

    if (insertError) {
      setError(insertError.message)
    } else if (data) {
      setEntries((current) => [...current, data])
    }
    setSaving(false)
  }

  async function removeEntry(id) {
    setError('')
    const { error: deleteError } = await supabase.from('water_logs').delete().eq('id', id)
    if (deleteError) {
      setError(deleteError.message)
    } else {
      setEntries((current) => current.filter((entry) => entry.id !== id))
    }
  }

  function handleCustomAmount(event) {
    event.preventDefault()
    addWater(customAmount)
  }

  return (
    <section className="bg-gradient-to-br from-cyan-950/70 to-zinc-900 border border-cyan-900/70 rounded-xl p-4 space-y-4 transition-colors">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="rounded-lg bg-cyan-900/70 p-2 text-cyan-300">
            <Droplets className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-semibold">Hidratação</h2>
            <p className="text-xs text-zinc-400">Meta pessoal ajustável em Medidas</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onOpenMeasurements}
          className="text-xs text-cyan-300 hover:text-cyan-100 transition"
        >
          Ajustar meta
        </button>
      </div>

      {error && <p role="alert" className="text-sm text-rose-300">{error}</p>}

      <div className="flex items-end justify-between gap-3">
        <div>
          <span className="text-3xl font-bold tracking-tight">
            {(totalMl / 1000).toFixed(2)}
          </span>
          <span className="text-sm text-zinc-400 ml-1">L</span>
        </div>
        <p className="text-sm text-zinc-400">
          Meta: {(waterGoalMl / 1000).toFixed(1)} L
        </p>
      </div>

      <div
        className="h-2.5 bg-zinc-800 rounded-full overflow-hidden"
        role="progressbar"
        aria-valuenow={Math.round(progress)}
        aria-valuemin="0"
        aria-valuemax="100"
        aria-label="Progresso da meta diária de água"
      >
        <div
          className="h-full bg-cyan-400 rounded-full transition-all duration-500"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        {quickAmounts.map((amount) => (
          <button
            key={amount}
            type="button"
            disabled={saving || loading}
            onClick={() => addWater(amount)}
            className="bg-zinc-950/70 hover:bg-cyan-900/70 disabled:opacity-50 border border-zinc-700 hover:border-cyan-700 rounded-lg px-3 py-2 text-sm transition"
          >
            +{amount} ml
          </button>
        ))}
      </div>

      <form onSubmit={handleCustomAmount} className="flex gap-2">
        <label className="sr-only" htmlFor="custom-water-amount">Quantidade de água em ml</label>
        <input
          id="custom-water-amount"
          type="number"
          min="1"
          max="10000"
          step="50"
          required
          value={customAmount}
          onChange={(event) => setCustomAmount(event.target.value)}
          className="min-w-0 flex-1 bg-zinc-950/70 border border-zinc-700 rounded-lg px-3 py-2 text-sm focus:border-cyan-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={saving || loading}
          className="bg-cyan-700 hover:bg-cyan-600 disabled:opacity-50 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
        >
          Adicionar ml
        </button>
      </form>

      {loading ? (
        <p className="text-xs text-zinc-500">Carregando registros de água...</p>
      ) : entries.length > 0 ? (
        <div className="flex flex-wrap gap-2 border-t border-cyan-900/60 pt-3">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className="inline-flex items-center gap-2 bg-zinc-950/60 border border-zinc-800 rounded-full pl-3 pr-1.5 py-1 text-xs text-zinc-300"
            >
              <span>
                {Number(entry.amount_ml)} ml ·{' '}
                {new Date(entry.created_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <button
                type="button"
                onClick={() => removeEntry(entry.id)}
                className="p-1 text-zinc-500 hover:text-rose-400 transition"
                aria-label={`Remover registro de ${entry.amount_ml} ml`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <p className="border-t border-cyan-900/60 pt-3 text-xs text-zinc-500">
          Nenhum registro de água nesta data.
        </p>
      )}
    </section>
  )
}
