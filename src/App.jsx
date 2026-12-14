import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import {
  Plus,
  Trash2,
  Target,
  Utensils,
  Calendar,
  Check,
  Pencil,
  X,
  RefreshCw,
  Ruler,
  LogOut,
  BarChart3,
  Dumbbell,
  LayoutGrid,
  List,
  ChevronDown,
  FileText,
} from 'lucide-react'
import { supabase } from './lib/supabase'
import { calculateItemMacros, getTodayISO } from './utils/macros'
import { groupMealEntries } from './utils/mealEntries'
import AuthScreen from './components/AuthScreen'
import BodyMeasurements from './components/BodyMeasurements'
import HydrationTracker from './components/HydrationTracker'
import TrainingTracker from './components/TrainingTracker'

const Dashboard = lazy(() => import('./components/Dashboard'))
const Reports = lazy(() => import('./components/Reports'))

export default function App() {
  const [session, setSession] = useState(null)
  const [authLoading, setAuthLoading] = useState(true)
  const [loadedUserId, setLoadedUserId] = useState(null)
  const [activeTab, setActiveTab] = useState('meals')
  const [mealView, setMealView] = useState('cards')
  const [expandedMealIds, setExpandedMealIds] = useState(() => new Set())
  const [appError, setAppError] = useState('')
  const [selectedDate, setSelectedDate] = useState(getTodayISO())
  const [goal, setGoal] = useState(null)
  const [foods, setFoods] = useState([])
  const [templates, setTemplates] = useState([])
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [editingGoal, setEditingGoal] = useState(false)
  const [goalForm, setGoalForm] = useState({
    calories: 3200,
    protein: 175,
    carbs: 430,
    fat: 65,
  })

  const [activeTemplateModal, setActiveTemplateModal] = useState(null)
  const [templateMealLabel, setTemplateMealLabel] = useState('')
  const [templateDraftItems, setTemplateDraftItems] = useState([])

  const [singleFoodModal, setSingleFoodModal] = useState(false)
  const [singleMealLabel, setSingleMealLabel] = useState('Refeição Avulsa')
  const [selectedFoodId, setSelectedFoodId] = useState('')
  const [singleQuantity, setSingleQuantity] = useState(100)

  const [newFoodModal, setNewFoodModal] = useState(false)
  const [newFoodForm, setNewFoodForm] = useState({
    name: '',
    serving_unit: '100g',
    calories: '',
    protein: '',
    carbs: '',
    fat: '',
  })

  const [editingLogId, setEditingLogId] = useState(null)
  const [editingLogQty, setEditingLogQty] = useState('')

  const loadBaseData = useCallback(async () => {
    const [foodsRes, templatesRes] = await Promise.all([
      supabase.from('foods').select('*').order('name', { ascending: true }),
      supabase
        .from('meal_templates')
        .select('id, name, meal_template_items(id, quantity, food:foods(*))')
        .order('name', { ascending: true }),
    ])

    if (foodsRes.error || templatesRes.error) {
      setAppError(foodsRes.error?.message || templatesRes.error?.message)
      return false
    }

    if (foodsRes.data) {
      setFoods(foodsRes.data)
      setSelectedFoodId((current) =>
        foodsRes.data.length > 0 && !current ? foodsRes.data[0].id : current
      )
    }

    if (templatesRes.data) {
      setTemplates(templatesRes.data)
    }
    return true
  }, [])

  useEffect(() => {
    let active = true
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setAuthLoading(false)
      if (!nextSession) {
        setLoadedUserId(null)
        setGoal(null)
        setLogs([])
        setFoods([])
        setTemplates([])
        setLoading(true)
      }
    })

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) {
        setAppError(error.message)
      } else {
        setSession(data.session)
      }
      setAuthLoading(false)
    })

    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [])

  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) return

    let active = true
    async function initializeUserData() {
      setAppError('')
      const { error } = await supabase.rpc('claim_legacy_macro_data')
      if (error) {
        if (active) {
          setAppError(`Não foi possível preparar seus dados antigos: ${error.message}`)
          setLoading(false)
        }
        return
      }
      const loaded = await loadBaseData()
      if (active && loaded) {
        setLoadedUserId(userId)
      } else if (active) {
        setLoading(false)
      }
    }

    initializeUserData()
    return () => {
      active = false
    }
  }, [session?.user?.id, loadBaseData])

  async function loadGoal(dateStr) {
    const { data, error } = await supabase
      .from('daily_goals')
      .select('*')
      .lte('effective_date', dateStr)
      .order('effective_date', { ascending: false })
      .order('updated_at', { ascending: false })
      .limit(1)

    if (error) {
      setAppError(error.message)
      return
    }

    const currentGoal = data?.[0] || null
    setGoal(currentGoal)
    if (currentGoal) {
      setGoalForm({
        calories: Number(currentGoal.calories),
        protein: Number(currentGoal.protein),
        carbs: Number(currentGoal.carbs),
        fat: Number(currentGoal.fat),
      })
    }
  }

  async function loadLogs(dateStr) {
    const { data, error } = await supabase
      .from('daily_logs')
      .select('*, food:foods(*)')
      .eq('log_date', dateStr)
      .order('created_at', { ascending: true })

    if (error) {
      setAppError(error.message)
    } else {
      setLogs(data || [])
    }
    // This state update follows the completed asynchronous request.
    setLoading(false)
  }

  useEffect(() => {
    if (!session?.user?.id || loadedUserId !== session.user.id) return
    loadLogs(selectedDate)
    loadGoal(selectedDate)
  }, [selectedDate, session?.user?.id, loadedUserId])

  const totals = useMemo(() => {
    return logs.reduce(
      (acc, item) => ({
        calories: acc.calories + Number(item.calculated_kcal),
        protein: acc.protein + Number(item.calculated_prot),
        carbs: acc.carbs + Number(item.calculated_carb),
        fat: acc.fat + Number(item.calculated_fat),
      }),
      { calories: 0, protein: 0, carbs: 0, fat: 0 }
    )
  }, [logs])

  const groupedLogs = useMemo(() => {
    return groupMealEntries(logs)
  }, [logs])

  async function handleSaveGoal(e) {
    e.preventDefault()
    setSaving(true)
    setAppError('')
    const payload = {
      calories: Number(goalForm.calories),
      protein: Number(goalForm.protein),
      carbs: Number(goalForm.carbs),
      fat: Number(goalForm.fat),
      effective_date: selectedDate,
      updated_at: new Date().toISOString(),
    }

    const { data, error } = await supabase.from('daily_goals').insert(payload).select().single()
    if (error) {
      setAppError(error.message)
    } else if (data) {
      setGoal(data)
    }

    setSaving(false)
    setEditingGoal(false)
  }

  function openTemplateModal(template) {
    setActiveTemplateModal(template)
    setTemplateMealLabel(template.name)
    setTemplateDraftItems(
      (template.meal_template_items || []).map((item) => ({
        food: item.food,
        quantity: Number(item.quantity),
      }))
    )
  }

  function openCustomMealModal() {
    const firstFood = foods[0]
    setActiveTemplateModal({ id: null, name: 'Refeição', custom: true })
    setTemplateMealLabel('')
    setTemplateDraftItems(
      firstFood
        ? [{ food: firstFood, quantity: firstFood.serving_unit === '100g' ? 100 : 1 }]
        : []
    )
  }

  function updateDraftItemQty(index, value) {
    setTemplateDraftItems((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, quantity: value } : item))
    )
  }

  function removeDraftItem(index) {
    setTemplateDraftItems((prev) => prev.filter((_, idx) => idx !== index))
  }

  function addDraftFood() {
    if (!foods.length) return
    const defaultFood = foods[0]
    setTemplateDraftItems((prev) => [
      ...prev,
      { food: defaultFood, quantity: defaultFood.serving_unit === '100g' ? 100 : 1 },
    ])
  }

  function changeDraftFood(index, foodId) {
    const found = foods.find((f) => f.id === foodId)
    if (!found) return
    setTemplateDraftItems((prev) =>
      prev.map((item, idx) =>
        idx === index
          ? { food: found, quantity: found.serving_unit === '100g' ? 100 : 1 }
          : item
      )
    )
  }

  async function handleConfirmTemplateLog() {
    const validItems = templateDraftItems.filter((i) => Number(i.quantity) > 0)
    if (!validItems.length) return

    setSaving(true)
    setAppError('')
    const mealEntryId = crypto.randomUUID()
    const rows = validItems.map((item) => {
      const m = calculateItemMacros(item.food, item.quantity)
      return {
        meal_entry_id: mealEntryId,
        log_date: selectedDate,
        meal_label: templateMealLabel.trim() || activeTemplateModal.name,
        food_id: item.food.id,
        quantity: Number(item.quantity),
        calculated_kcal: m.calories,
        calculated_prot: m.protein,
        calculated_carb: m.carbs,
        calculated_fat: m.fat,
      }
    })

    const { error } = await supabase.from('daily_logs').insert(rows)
    if (error) {
      setAppError(error.message)
      setSaving(false)
      return
    }
    await loadLogs(selectedDate)
    setSaving(false)
    setActiveTemplateModal(null)
  }

  async function handleAddSingleFood(e) {
    e.preventDefault()
    const food = foods.find((f) => f.id === selectedFoodId)
    if (!food || Number(singleQuantity) <= 0) return

    setSaving(true)
    setAppError('')
    const m = calculateItemMacros(food, singleQuantity)
    const { error } = await supabase.from('daily_logs').insert({
      meal_entry_id: crypto.randomUUID(),
      log_date: selectedDate,
      meal_label: singleMealLabel.trim() || 'Refeição Avulsa',
      food_id: food.id,
      quantity: Number(singleQuantity),
      calculated_kcal: m.calories,
      calculated_prot: m.protein,
      calculated_carb: m.carbs,
      calculated_fat: m.fat,
    })

    if (error) {
      setAppError(error.message)
      setSaving(false)
      return
    }
    await loadLogs(selectedDate)
    setSaving(false)
    setSingleFoodModal(false)
  }

  async function handleCreateFood(e) {
    e.preventDefault()
    setSaving(true)
    setAppError('')
    const { data, error } = await supabase
      .from('foods')
      .insert({
        name: newFoodForm.name.trim(),
        serving_unit: newFoodForm.serving_unit,
        calories: Number(newFoodForm.calories),
        protein: Number(newFoodForm.protein),
        carbs: Number(newFoodForm.carbs),
        fat: Number(newFoodForm.fat),
      })
      .select()
      .single()

    if (error) {
      setAppError(error.message)
      setSaving(false)
      return
    }

    if (data) {
      await loadBaseData()
      setSelectedFoodId(data.id)
    }

    setNewFoodForm({
      name: '',
      serving_unit: '100g',
      calories: '',
      protein: '',
      carbs: '',
      fat: '',
    })
    setSaving(false)
    setNewFoodModal(false)
  }

  async function handleUpdateLogQuantity(log) {
    const qty = Number(editingLogQty)
    if (qty <= 0) return

    setSaving(true)
    setAppError('')
    const m = calculateItemMacros(log.food, qty)
    const { error } = await supabase
      .from('daily_logs')
      .update({
        quantity: qty,
        calculated_kcal: m.calories,
        calculated_prot: m.protein,
        calculated_carb: m.carbs,
        calculated_fat: m.fat,
      })
      .eq('id', log.id)

    if (error) {
      setAppError(error.message)
      setSaving(false)
      return
    }
    setEditingLogId(null)
    await loadLogs(selectedDate)
    setSaving(false)
  }

  async function handleDeleteLog(id) {
    setAppError('')
    const { error } = await supabase.from('daily_logs').delete().eq('id', id)
    if (error) {
      setAppError(error.message)
    } else {
      setLogs((prev) => prev.filter((item) => item.id !== id))
    }
  }

  const macroCards = [
    {
      label: 'Calorias',
      unit: 'kcal',
      consumed: totals.calories,
      target: Number(goal?.calories || 0),
      barColor: 'bg-emerald-500',
    },
    {
      label: 'Proteínas',
      unit: 'g',
      consumed: totals.protein,
      target: Number(goal?.protein || 0),
      barColor: 'bg-sky-500',
    },
    {
      label: 'Carboidratos',
      unit: 'g',
      consumed: totals.carbs,
      target: Number(goal?.carbs || 0),
      barColor: 'bg-amber-500',
    },
    {
      label: 'Gorduras',
      unit: 'g',
      consumed: totals.fat,
      target: Number(goal?.fat || 0),
      barColor: 'bg-rose-500',
    },
  ]

  if (authLoading) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-400 flex items-center justify-center">
        Verificando sessão...
      </div>
    )
  }

  if (!session) {
    return <AuthScreen />
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-16 print:bg-white print:pb-0">
      <header className="border-b border-zinc-800 bg-zinc-900/80 sticky top-0 z-10 backdrop-blur print:hidden">
        <div className="max-w-4xl mx-auto px-4 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Utensils className="w-6 h-6 text-emerald-400" />
            <h1 className="text-lg font-bold tracking-tight">Controle de Macros</h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <nav className="flex items-center gap-1 bg-zinc-950 border border-zinc-800 rounded-lg p-1">
              <button
                onClick={() => setActiveTab('meals')}
                className={`px-3 py-1.5 rounded-md text-sm ${activeTab === 'meals' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
              >
                Refeições
              </button>
              <button
                onClick={() => {
                  setActiveTab('training')
                  setEditingGoal(false)
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm ${activeTab === 'training' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
              >
                <Dumbbell className="w-4 h-4" />
                Treino
              </button>
              <button
                onClick={() => {
                  setActiveTab('body')
                  setEditingGoal(false)
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm ${activeTab === 'body' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
              >
                <Ruler className="w-4 h-4" />
                Medidas
              </button>
              <button
                onClick={() => {
                  setActiveTab('dashboard')
                  setEditingGoal(false)
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm ${activeTab === 'dashboard' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
              >
                <BarChart3 className="w-4 h-4" />
                Visão geral
              </button>
              <button
                onClick={() => {
                  setActiveTab('reports')
                  setEditingGoal(false)
                }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm ${activeTab === 'reports' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
              >
                <FileText className="w-4 h-4" />
                Relatórios
              </button>
            </nav>

            {activeTab === 'meals' && (
              <>
                <div className="flex items-center gap-2 bg-zinc-800 px-3 py-1.5 rounded-lg border border-zinc-700">
                  <Calendar className="w-4 h-4 text-zinc-400" />
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => {
                      setLoading(true)
                      setSelectedDate(e.target.value)
                    }}
                    className="bg-transparent text-sm text-zinc-100 focus:outline-none"
                  />
                </div>

                <button
                  onClick={() => setEditingGoal((prev) => !prev)}
                  className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-sm px-3 py-1.5 rounded-lg border border-zinc-700 transition cursor-pointer"
                >
                  <Target className="w-4 h-4 text-emerald-400" />
                  <span>Metas</span>
                </button>
              </>
            )}

            <button
              onClick={async () => {
                const { error } = await supabase.auth.signOut()
                if (error) setAppError(error.message)
              }}
              className="flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-100 px-2 py-1.5"
              title={`Sair de ${session.user.email}`}
            >
              <LogOut className="w-4 h-4" />
              Sair
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-4 pt-6 space-y-6 print:max-w-none print:p-0">
        {appError && (
          <p role="alert" className="bg-rose-950/60 border border-rose-900 rounded-lg p-3 text-sm text-rose-300">
            {appError}
          </p>
        )}
        {activeTab === 'body' ? (
          <BodyMeasurements onGoalsChanged={() => loadGoal(selectedDate)} />
        ) : activeTab === 'dashboard' ? (
          <Suspense
            fallback={
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-10 text-center text-sm text-zinc-500">
                Carregando painel...
              </div>
            }
          >
            <Dashboard />
          </Suspense>
        ) : activeTab === 'reports' ? (
          <Suspense
            fallback={
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-10 text-center text-sm text-zinc-500">
                Carregando relatórios...
              </div>
            }
          >
            <Reports />
          </Suspense>
        ) : activeTab === 'training' ? (
          <TrainingTracker />
        ) : (
          <>
        {editingGoal && (
          <form
            onSubmit={handleSaveGoal}
            className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm uppercase tracking-wider text-zinc-400">
                Configurar Meta Diária
              </h2>
              <button
                type="button"
                onClick={() => setEditingGoal(false)}
                className="text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { key: 'calories', label: 'Calorias (kcal)' },
                { key: 'protein', label: 'Proteína (g)' },
                { key: 'carbs', label: 'Carboidrato (g)' },
                { key: 'fat', label: 'Gordura (g)' },
              ].map((field) => (
                <label key={field.key} className="block space-y-1">
                  <span className="text-xs text-zinc-400">{field.label}</span>
                  <input
                    type="number"
                    step="any"
                    required
                    value={goalForm[field.key]}
                    onChange={(e) =>
                      setGoalForm((prev) => ({ ...prev, [field.key]: e.target.value }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </label>
              ))}
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition cursor-pointer"
              >
                Salvar Metas
              </button>
            </div>
          </form>
        )}

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {macroCards.map((card) => {
            const remaining = card.target - card.consumed
            const pct = card.target > 0 ? Math.min(100, (card.consumed / card.target) * 100) : 0
            const exceeded = remaining < 0

            return (
              <div
                key={card.label}
                className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 flex flex-col justify-between space-y-3"
              >
                <div className="flex items-baseline justify-between">
                  <span className="text-sm font-medium text-zinc-400">{card.label}</span>
                  <span className="text-xs text-zinc-500">
                    Meta: {card.target.toFixed(0)} {card.unit}
                  </span>
                </div>

                <div>
                  <div className="text-2xl font-bold tracking-tight">
                    {card.consumed.toFixed(1)}{' '}
                    <span className="text-sm font-normal text-zinc-400">{card.unit}</span>
                  </div>
                  <div
                    className={`text-xs mt-1 font-medium ${
                      exceeded ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {exceeded
                      ? `Excedeu ${Math.abs(remaining).toFixed(1)} ${card.unit}`
                      : `Faltam ${remaining.toFixed(1)} ${card.unit}`}
                  </div>
                </div>

                <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full transition-all duration-300 ${
                      exceeded ? 'bg-rose-500' : card.barColor
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            )
          })}
        </section>

        <HydrationTracker
          key={selectedDate}
          selectedDate={selectedDate}
          onOpenMeasurements={() => setActiveTab('body')}
        />

        <section className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
              Lançamento (Refeições, Templates e Alimentos)
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={openCustomMealModal}
                disabled={!foods.length}
                className="flex items-center gap-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-medium px-3 py-1.5 rounded-lg transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nova Refeição</span>
              </button>
              <button
                onClick={() => setSingleFoodModal(true)}
                className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-xs font-medium px-3 py-1.5 rounded-lg border border-zinc-700 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                <span>Item Avulso</span>
              </button>
              <button
                onClick={() => setNewFoodModal(true)}
                className="flex items-center gap-1.5 bg-zinc-800 hover:bg-zinc-700 text-xs font-medium px-3 py-1.5 rounded-lg border border-zinc-700 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-sky-400" />
                <span>Novo Alimento</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {templates.map((tpl) => {
              const tplTotals = (tpl.meal_template_items || []).reduce(
                (acc, item) => {
                  const m = calculateItemMacros(item.food, item.quantity)
                  return {
                    kcal: acc.kcal + m.calories,
                    prot: acc.prot + m.protein,
                    carb: acc.carb + m.carbs,
                  }
                },
                { kcal: 0, prot: 0, carb: 0 }
              )

              return (
                <button
                  key={tpl.id}
                  onClick={() => openTemplateModal(tpl)}
                  className="text-left bg-zinc-950 hover:bg-zinc-800/80 border border-zinc-800 hover:border-emerald-500/50 rounded-lg p-3 transition cursor-pointer group"
                >
                  <div className="font-medium text-sm text-zinc-100 group-hover:text-emerald-400 transition">
                    {tpl.name}
                  </div>
                  <div className="text-xs text-zinc-400 mt-1">
                    {tplTotals.kcal.toFixed(0)} kcal · {tplTotals.prot.toFixed(1)}g P ·{' '}
                    {tplTotals.carb.toFixed(1)}g C
                  </div>
                </button>
              )
            })}
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-zinc-400">
                Ocasiões do Dia ({selectedDate})
              </h2>
              <p className="text-xs text-zinc-500 mt-1">
                {groupedLogs.length} {groupedLogs.length === 1 ? 'refeição registrada' : 'refeições registradas'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-zinc-900 border border-zinc-800 rounded-lg p-1">
                <button
                  type="button"
                  aria-pressed={mealView === 'cards'}
                  onClick={() => setMealView('cards')}
                  className={`p-1.5 rounded-md transition ${mealView === 'cards' ? 'bg-zinc-700 text-white' : 'text-zinc-500 hover:text-zinc-200'}`}
                  title="Cartões detalhados"
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-pressed={mealView === 'compact'}
                  onClick={() => setMealView('compact')}
                  className={`p-1.5 rounded-md transition ${mealView === 'compact' ? 'bg-zinc-700 text-white' : 'text-zinc-500 hover:text-zinc-200'}`}
                  title="Lista compacta"
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
              <button
                onClick={() => {
                  setLoading(true)
                  loadLogs(selectedDate)
                }}
                className="text-zinc-400 hover:text-zinc-200 p-1 cursor-pointer"
                title="Atualizar"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center text-sm text-zinc-500">
              Carregando refeições...
            </div>
          ) : groupedLogs.length === 0 ? (
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center text-sm text-zinc-500">
              Nenhuma refeição lançada nesta data. Use “Nova Refeição” ou um template acima para registrar.
            </div>
          ) : (
            groupedLogs.map((meal) => {
              const mealSum = meal.items.reduce(
                (acc, i) => ({
                  kcal: acc.kcal + Number(i.calculated_kcal),
                  prot: acc.prot + Number(i.calculated_prot),
                  carb: acc.carb + Number(i.calculated_carb),
                  fat: acc.fat + Number(i.calculated_fat),
                }),
                { kcal: 0, prot: 0, carb: 0, fat: 0 }
              )
              const collapsed =
                mealView === 'compact' && !expandedMealIds.has(meal.id)
              const mealTime = meal.createdAt
                ? new Date(meal.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : ''

              return (
                <div
                  key={meal.id}
                  className={`bg-zinc-900 border border-zinc-800 overflow-hidden transition-all duration-200 ${
                    mealView === 'cards' ? 'rounded-xl shadow-sm' : 'rounded-lg hover:border-zinc-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedMealIds((current) => {
                        const next = new Set(current)
                        if (next.has(meal.id)) next.delete(meal.id)
                        else next.add(meal.id)
                        return next
                      })
                    }
                    className="w-full bg-zinc-800/60 hover:bg-zinc-800 px-4 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 text-left transition"
                  >
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-zinc-100">{meal.label}</span>
                      {meal.totalOccurrences > 1 && (
                        <span className="text-[11px] bg-emerald-950 text-emerald-300 border border-emerald-900 rounded-full px-2 py-0.5">
                          Ocasião {meal.occurrence} de {meal.totalOccurrences}
                        </span>
                      )}
                      {mealTime && <span className="text-xs text-zinc-500">{mealTime}</span>}
                    </span>
                    <span className="flex items-center gap-2 text-xs text-zinc-300">
                      {mealSum.kcal.toFixed(0)} kcal · {mealSum.prot.toFixed(1)}g P ·{' '}
                      {mealSum.carb.toFixed(1)}g C · {mealSum.fat.toFixed(1)}g G
                      {mealView === 'compact' && (
                        <ChevronDown
                          className={`w-4 h-4 transition-transform ${collapsed ? '' : 'rotate-180'}`}
                        />
                      )}
                    </span>
                  </button>

                  {!collapsed && (
                    <div className="divide-y divide-zinc-800/70 animate-in fade-in duration-200">
                    {meal.items.map((log) => {
                      const isEditing = editingLogId === log.id
                      const unitSuffix = log.food?.serving_unit === '100g' ? 'g' : ' un'

                      return (
                        <div
                          key={log.id}
                          className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
                        >
                          <div>
                            <div className="font-medium text-zinc-200">{log.food?.name}</div>
                            <div className="text-xs text-zinc-400">
                              {Number(log.calculated_kcal).toFixed(0)} kcal ·{' '}
                              {Number(log.calculated_prot).toFixed(1)}g P ·{' '}
                              {Number(log.calculated_carb).toFixed(1)}g C ·{' '}
                              {Number(log.calculated_fat).toFixed(1)}g G
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {isEditing ? (
                              <>
                                <input
                                  type="number"
                                  step="any"
                                  value={editingLogQty}
                                  onChange={(e) => setEditingLogQty(e.target.value)}
                                  className="w-20 bg-zinc-950 border border-emerald-500 rounded px-2 py-1 text-xs text-right"
                                />
                                <button
                                  onClick={() => handleUpdateLogQuantity(log)}
                                  className="p-1.5 bg-emerald-600 hover:bg-emerald-500 rounded text-white cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => setEditingLogId(null)}
                                  className="p-1.5 bg-zinc-800 hover:bg-zinc-700 rounded text-zinc-300 cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </>
                            ) : (
                              <>
                                <span className="text-xs font-mono bg-zinc-800 px-2.5 py-1 rounded text-zinc-300">
                                  {Number(log.quantity)}
                                  {unitSuffix}
                                </span>
                                <button
                                  onClick={() => {
                                    setEditingLogId(log.id)
                                    setEditingLogQty(log.quantity)
                                  }}
                                  className="p-1.5 text-zinc-400 hover:text-zinc-100 cursor-pointer"
                                  title="Editar quantidade"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  onClick={() => handleDeleteLog(log.id)}
                                  className="p-1.5 text-zinc-400 hover:text-rose-400 cursor-pointer"
                                  title="Remover item"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      )
                    })}
                    </div>
                  )}
                </div>
              )
            })
          )}
        </section>
          </>
        )}
      </main>

      {activeTemplateModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl max-w-lg w-full p-5 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">
                {activeTemplateModal.custom ? 'Montar Refeição' : 'Lançar e Ajustar Refeição'}
              </h3>
              <button
                onClick={() => setActiveTemplateModal(null)}
                className="text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Nome da refeição no diário</span>
              <input
                type="text"
                value={templateMealLabel}
                onChange={(e) => setTemplateMealLabel(e.target.value)}
                placeholder={activeTemplateModal.custom ? 'Ex.: Almoço, Lanche da tarde' : undefined}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </label>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs text-zinc-400">
                  {activeTemplateModal.custom
                    ? 'Adicione quantos alimentos quiser à refeição'
                    : 'Ajuste quantidades antes de salvar (ex.: remover feijão ou subir arroz)'}
                </span>
                <button
                  type="button"
                  onClick={addDraftFood}
                  className="text-xs text-emerald-400 hover:text-emerald-300 flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Ingrediente</span>
                </button>
              </div>

              {templateDraftItems.map((item, idx) => {
                const m = calculateItemMacros(item.food, item.quantity || 0)
                return (
                  <div
                    key={idx}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 flex flex-wrap items-center gap-2"
                  >
                    <select
                      value={item.food.id}
                      onChange={(e) => changeDraftFood(idx, e.target.value)}
                      className="flex-1 min-w-[160px] bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs"
                    >
                      {foods.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        step="any"
                        value={item.quantity}
                        onChange={(e) => updateDraftItemQty(idx, e.target.value)}
                        className="w-20 bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5 text-xs text-right"
                      />
                      <span className="text-xs text-zinc-400 w-7">
                        {item.food.serving_unit === '100g' ? 'g' : 'un'}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeDraftItem(idx)}
                      className="text-zinc-500 hover:text-rose-400 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                    <div className="w-full text-[11px] text-zinc-400">
                      {m.calories} kcal · {m.protein}g P · {m.carbs}g C · {m.fat}g G
                    </div>
                  </div>
                )
              })}
            </div>

            {templateDraftItems.length > 0 && (
              <div className="text-xs text-zinc-300 bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2">
                Total:{' '}
                {(() => {
                  const sum = templateDraftItems.reduce(
                    (acc, item) => {
                      const m = calculateItemMacros(item.food, item.quantity || 0)
                      return {
                        kcal: acc.kcal + m.calories,
                        prot: acc.prot + m.protein,
                        carb: acc.carb + m.carbs,
                        fat: acc.fat + m.fat,
                      }
                    },
                    { kcal: 0, prot: 0, carb: 0, fat: 0 }
                  )
                  return `${sum.kcal.toFixed(0)} kcal · ${sum.prot.toFixed(1)}g P · ${sum.carb.toFixed(1)}g C · ${sum.fat.toFixed(1)}g G`
                })()}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveTemplateModal(null)}
                className="px-4 py-2 text-sm bg-zinc-800 hover:bg-zinc-700 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleConfirmTemplateLog}
                className="px-4 py-2 text-sm font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg cursor-pointer"
              >
                {saving ? 'Salvando...' : 'Adicionar ao Dia'}
              </button>
            </div>
          </div>
        </div>
      )}

      {singleFoodModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddSingleFood}
            className="bg-zinc-900 border border-zinc-800 rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Adicionar Item Avulso</h3>
              <button
                type="button"
                onClick={() => setSingleFoodModal(false)}
                className="text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Grupo / Refeição</span>
              <input
                type="text"
                value={singleMealLabel}
                onChange={(e) => setSingleMealLabel(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Alimento</span>
              <select
                value={selectedFoodId}
                onChange={(e) => setSelectedFoodId(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
              >
                {foods.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name} ({f.serving_unit === '100g' ? 'por 100g' : 'por unidade'})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Quantidade (gramas ou unidades)</span>
              <input
                type="number"
                step="any"
                required
                value={singleQuantity}
                onChange={(e) => setSingleQuantity(e.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSingleFoodModal(false)}
                className="px-4 py-2 text-sm bg-zinc-800 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg cursor-pointer"
              >
                Adicionar
              </button>
            </div>
          </form>
        </div>
      )}

      {newFoodModal && (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateFood}
            className="bg-zinc-900 border border-zinc-800 rounded-xl max-w-md w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base">Cadastrar Novo Alimento</h3>
              <button
                type="button"
                onClick={() => setNewFoodModal(false)}
                className="text-zinc-400 hover:text-zinc-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Nome do alimento</span>
              <input
                type="text"
                required
                placeholder="Ex.: Ovo inteiro cozido"
                value={newFoodForm.name}
                onChange={(e) => setNewFoodForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-zinc-400">Base de medida dos macros</span>
              <select
                value={newFoodForm.serving_unit}
                onChange={(e) => setNewFoodForm((p) => ({ ...p, serving_unit: e.target.value }))}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
              >
                <option value="100g">A cada 100g</option>
                <option value="unit">Por 1 unidade / porção</option>
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              {[
                { key: 'calories', label: 'Calorias (kcal)' },
                { key: 'protein', label: 'Proteínas (g)' },
                { key: 'carbs', label: 'Carboidratos (g)' },
                { key: 'fat', label: 'Gorduras (g)' },
              ].map((f) => (
                <label key={f.key} className="block space-y-1">
                  <span className="text-xs text-zinc-400">{f.label}</span>
                  <input
                    type="number"
                    step="any"
                    required
                    value={newFoodForm[f.key]}
                    onChange={(e) =>
                      setNewFoodForm((p) => ({ ...p, [f.key]: e.target.value }))
                    }
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                  />
                </label>
              ))}
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFoodModal(false)}
                className="px-4 py-2 text-sm bg-zinc-800 rounded-lg cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-4 py-2 text-sm font-medium bg-sky-600 hover:bg-sky-500 text-white rounded-lg cursor-pointer"
              >
                Salvar Alimento
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}