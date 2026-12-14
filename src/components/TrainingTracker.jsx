import { Suspense, lazy, useCallback, useEffect, useMemo, useState } from 'react'
import { Activity, AlertTriangle, ChevronLeft, ChevronRight, Dumbbell, Repeat, Trash2 } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { getTodayISO } from '../utils/macros'
import {
  buildExerciseProgression,
  findExerciseByName,
  findSimilarExercises,
  findSubgroup,
  findPreviousTrainingSession,
  createTrainingSetEntries,
  getWeekBounds,
  getMuscleSubgroups,
  groupTrainingEntries,
  muscleGroups,
  muscleSubgroups,
  shiftDate,
  summarizeTraining,
} from '../utils/training'

import ExerciseSelect, { NEW_EXERCISE } from './ExerciseSelect'
import ExerciseCatalog from './ExerciseCatalog'

const MuscleViewer3D = lazy(() => import('./MuscleViewer3D'))
const ExerciseProgress = lazy(() => import('./ExerciseProgress'))

const emptyExercise = {
  exercise_id: '',
  exercise_name: '',
  muscle_group: muscleGroups[0].key,
  muscle_subgroup: muscleSubgroups[muscleGroups[0].key][0].key,
  sets: [{ reps: '', weight_kg: '' }],
}

function formatDate(dateString) {
  return new Date(`${dateString}T12:00:00`).toLocaleDateString('pt-BR')
}

export default function TrainingTracker() {
  const [selectedDate, setSelectedDate] = useState(getTodayISO())
  const week = useMemo(() => getWeekBounds(selectedDate), [selectedDate])
  const [goals, setGoals] = useState({
    muscle_set_targets: {},
    cardio_sessions_target: 0,
    cardio_minutes_target: 0,
  })
  const [exercise, setExercise] = useState(emptyExercise)
  const [selectedSubgroup, setSelectedSubgroup] = useState(emptyExercise.muscle_subgroup)
  const [cardio, setCardio] = useState({ activity_name: 'Esteira', duration_minutes: 30 })
  const [entries, setEntries] = useState([])
  const [cardioEntries, setCardioEntries] = useState([])
  const [previousEntries, setPreviousEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savingGoals, setSavingGoals] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [exercises, setExercises] = useState([])
  const [progressExerciseId, setProgressExerciseId] = useState('')
  const [progressEntries, setProgressEntries] = useState([])
  const [progressLoading, setProgressLoading] = useState(false)
  const [progressVersion, setProgressVersion] = useState(0)

  const loadExercises = useCallback(async () => {
    const { data, error: loadError } = await supabase
      .from('exercises')
      .select('*, training_entries(count)')
      .order('name', { ascending: true })
    if (loadError) {
      setError(`Catálogo de exercícios indisponível: ${loadError.message}`)
      return []
    }
    setExercises(data || [])
    return data || []
  }, [])

  useEffect(() => {
    loadExercises()
  }, [loadExercises])

  useEffect(() => {
    if (!progressExerciseId) return
    let active = true
    async function loadProgress() {
      setProgressLoading(true)
      const { data, error: loadError } = await supabase
        .from('training_entries')
        .select('*')
        .eq('exercise_id', progressExerciseId)
        .order('performed_at', { ascending: true })
        .order('created_at', { ascending: true })
        .limit(2000)
      if (!active) return
      if (loadError) {
        setError(loadError.message)
      } else {
        setProgressEntries(data || [])
      }
      setProgressLoading(false)
    }
    loadProgress()
    return () => {
      active = false
    }
  }, [progressExerciseId, progressVersion])

  const loadData = useCallback(async () => {
    const [goalsResult, entriesResult, cardioResult, previousResult] = await Promise.all([
      supabase.from('training_goals').select('*').maybeSingle(),
      supabase
        .from('training_entries')
        .select('*')
        .gte('performed_at', week.start)
        .lte('performed_at', week.end)
        .order('performed_at', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('cardio_entries')
        .select('*')
        .gte('performed_at', week.start)
        .lte('performed_at', week.end)
        .order('performed_at', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('training_entries')
        .select('*')
        .lt('performed_at', week.start)
        .order('performed_at', { ascending: false })
        .order('created_at', { ascending: false })
        .limit(100),
    ])
    const failedResult = [goalsResult, entriesResult, cardioResult, previousResult].find(
      (result) => result.error
    )

    if (failedResult) {
      setError(failedResult.error.message)
    } else {
      const savedGoals = goalsResult.data
      setGoals({
        muscle_set_targets: savedGoals?.muscle_set_targets || {},
        cardio_sessions_target: Number(savedGoals?.cardio_sessions_target || 0),
        cardio_minutes_target: Number(savedGoals?.cardio_minutes_target || 0),
      })
      setEntries(entriesResult.data || [])
      setCardioEntries(cardioResult.data || [])
      setPreviousEntries(previousResult.data || [])
      setError('')
    }
    setLoading(false)
  }, [week.start, week.end])

  useEffect(() => {
    loadData()
  }, [loadData])

  function changeSelectedDate(date) {
    if (getWeekBounds(date).start !== week.start) setLoading(true)
    setSelectedDate(date)
  }

  const summary = useMemo(
    () => summarizeTraining(entries, cardioEntries, goals.muscle_set_targets),
    [entries, cardioEntries, goals.muscle_set_targets]
  )
  const groupedEntries = useMemo(() => groupTrainingEntries(entries), [entries])
  const groupedHistory = useMemo(
    () => groupTrainingEntries([...entries, ...previousEntries]),
    [entries, previousEntries]
  )

  async function saveGoals(event) {
    event.preventDefault()
    setSavingGoals(true)
    setError('')
    setNotice('')
    const { error: saveError } = await supabase.from('training_goals').upsert(
      {
        ...goals,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    )
    if (saveError) {
      setError(saveError.message)
    } else {
      setNotice('Metas semanais salvas.')
    }
    setSavingGoals(false)
  }

  const isNewExercise = exercise.exercise_id === NEW_EXERCISE
  const selectedCatalogExercise = exercises.find(({ id }) => id === exercise.exercise_id)
  const similarExercises = useMemo(
    () => (isNewExercise ? findSimilarExercises(exercise.exercise_name, exercises) : []),
    [isNewExercise, exercise.exercise_name, exercises]
  )
  const lastSelectedSession = useMemo(() => {
    if (!selectedCatalogExercise || progressExerciseId !== selectedCatalogExercise.id) return null
    return buildExerciseProgression(progressEntries).at(-1) || null
  }, [selectedCatalogExercise, progressExerciseId, progressEntries])

  function selectExercise(id) {
    setNotice('')
    if (id === NEW_EXERCISE) {
      setExercise((current) => ({ ...current, exercise_id: NEW_EXERCISE, exercise_name: '' }))
      return
    }
    const found = exercises.find((item) => item.id === id)
    if (!found) return
    setExercise((current) => ({
      ...current,
      exercise_id: found.id,
      exercise_name: found.name,
      muscle_group: found.muscle_group,
      muscle_subgroup: found.muscle_subgroup,
    }))
    if (found.muscle_subgroup) setSelectedSubgroup(found.muscle_subgroup)
    setProgressExerciseId(found.id)
  }

  function repeatLastSets() {
    if (!lastSelectedSession) return
    setExercise((current) => ({
      ...current,
      sets: lastSelectedSession.sets.flatMap(({ count, reps, weight_kg }) =>
        Array.from({ length: Math.max(1, count) }, () => ({ reps, weight_kg }))
      ).slice(0, 30),
    }))
  }

  async function addExercise(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')

    let catalogExercise = selectedCatalogExercise
    if (isNewExercise) {
      const name = exercise.exercise_name.trim()
      catalogExercise = findExerciseByName(name, exercises)
      if (!catalogExercise) {
        const { data, error: createError } = await supabase
          .from('exercises')
          .insert({
            name,
            muscle_group: exercise.muscle_group,
            muscle_subgroup: exercise.muscle_subgroup || null,
          })
          .select()
          .single()
        if (createError) {
          setError(
            createError.code === '23505'
              ? 'Já existe um exercício com esse nome. Selecione-o na lista.'
              : createError.message
          )
          setSaving(false)
          return
        }
        catalogExercise = data
      }
    }

    if (!catalogExercise) {
      setError('Selecione um exercício do catálogo ou cadastre um novo.')
      setSaving(false)
      return
    }

    const setEntries = createTrainingSetEntries(
      {
        ...exercise,
        exercise_id: catalogExercise.id,
        exercise_name: catalogExercise.name,
        muscle_group: catalogExercise.muscle_group,
        muscle_subgroup: catalogExercise.muscle_subgroup,
      },
      crypto.randomUUID(),
      selectedDate
    )
    const { error: saveError } = await supabase.from('training_entries').insert(setEntries)
    if (saveError) {
      setError(saveError.message)
      if (isNewExercise) await loadExercises()
    } else {
      setExercise((current) => ({
        ...current,
        exercise_id: catalogExercise.id,
        exercise_name: catalogExercise.name,
        muscle_group: catalogExercise.muscle_group,
        muscle_subgroup: catalogExercise.muscle_subgroup,
        sets: [{ reps: '', weight_kg: '' }],
      }))
      setNotice(`${setEntries.length} série(s) de ${catalogExercise.name} registrada(s).`)
      setProgressExerciseId(catalogExercise.id)
      setProgressVersion((version) => version + 1)
      await Promise.all([loadData(), loadExercises()])
    }
    setSaving(false)
  }

  async function refreshAfterCatalogChange() {
    const latest = await loadExercises()
    const stillExists = (id) => latest.some((item) => item.id === id)
    if (exercise.exercise_id && exercise.exercise_id !== NEW_EXERCISE && !stillExists(exercise.exercise_id)) {
      setExercise((current) => ({ ...current, exercise_id: '', exercise_name: '' }))
    }
    if (progressExerciseId && !stillExists(progressExerciseId)) {
      setProgressExerciseId('')
      setProgressEntries([])
    }
    setProgressVersion((version) => version + 1)
    await loadData()
  }

  function updateSet(index, field, value) {
    setExercise((current) => ({
      ...current,
      sets: current.sets.map((set, setIndex) =>
        setIndex === index ? { ...set, [field]: value } : set
      ),
    }))
  }

  function addSet() {
    setExercise((current) => {
      const lastSet = current.sets[current.sets.length - 1]
      return {
        ...current,
        sets: [...current.sets, { ...lastSet }],
      }
    })
  }

  function removeSet(index) {
    setExercise((current) => ({
      ...current,
      sets: current.sets.filter((_, setIndex) => setIndex !== index),
    }))
  }

  async function addCardio(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    const { error: saveError } = await supabase.from('cardio_entries').insert({
      activity_name: cardio.activity_name.trim(),
      duration_minutes: Number(cardio.duration_minutes),
      performed_at: selectedDate,
    })
    if (saveError) {
      setError(saveError.message)
    } else {
      await loadData()
    }
    setSaving(false)
  }

  async function removeEntry(table, id) {
    setError('')
    const { error: deleteError } = await supabase.from(table).delete().eq('id', id)
    if (deleteError) {
      setError(deleteError.message)
    } else {
      await loadData()
    }
  }

  async function removeExerciseSession(session) {
    setError('')
    const { error: deleteError } = await supabase
      .from('training_entries')
      .delete()
      .in('id', session.entries.map((entry) => entry.id))
    if (deleteError) {
      setError(deleteError.message)
    } else {
      setProgressVersion((version) => version + 1)
      await Promise.all([loadData(), loadExercises()])
    }
  }

  function getPreviousEntry(entry) {
    return findPreviousTrainingSession(entry, groupedHistory)
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold">Treino</h2>
          <p className="text-sm text-zinc-400 mt-1">
            Volume semanal por grupo muscular, progressão e cardio.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => changeSelectedDate(shiftDate(selectedDate, -7))}
            className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
            aria-label="Semana anterior"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <label className="flex items-center gap-2 rounded-lg bg-zinc-900 border border-zinc-800 px-3 py-2 text-sm">
            <span className="text-zinc-400">Data</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => changeSelectedDate(event.target.value)}
              className="bg-transparent text-zinc-100"
            />
          </label>
          <button
            type="button"
            onClick={() => changeSelectedDate(shiftDate(selectedDate, 7))}
            className="p-2 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white"
            aria-label="Próxima semana"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      <p className="text-xs text-zinc-500">
        Semana de {formatDate(week.start)} a {formatDate(week.end)}
      </p>
      {error && (
        <p role="alert" className="bg-rose-950/60 border border-rose-900 rounded-lg p-3 text-sm text-rose-300">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="bg-emerald-950/60 border border-emerald-900 rounded-lg p-3 text-sm text-emerald-300">
          {notice}
        </p>
      )}

      <form onSubmit={saveGoals} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-4">
        <div>
          <h3 className="font-semibold">Metas semanais</h3>
          <p className="text-xs text-zinc-500 mt-1">
            Defina o número de séries por grupo e a quantidade e duração total do cardio.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {muscleGroups.map(({ key, label }) => (
            <fieldset key={key} className="col-span-full border-t border-zinc-800 pt-3">
              <legend className="text-sm font-medium text-zinc-200 mb-2">{label}</legend>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                {getMuscleSubgroups(key).map((subgroup) => (
                  <label key={subgroup.key} className="space-y-1">
                    <span className="text-xs text-zinc-400">{subgroup.label} (séries)</span>
                    <input
                      type="number"
                      min="0"
                      max="300"
                      required
                      value={goals.muscle_set_targets[subgroup.key] ?? 0}
                      onChange={(event) =>
                        setGoals((current) => ({
                          ...current,
                          muscle_set_targets: {
                            ...current.muscle_set_targets,
                            [subgroup.key]: Number(event.target.value),
                          },
                        }))
                      }
                      className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                    />
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
          <label className="space-y-1">
            <span className="text-xs text-zinc-400">Cardio (sessões/semana)</span>
            <input
              type="number"
              min="0"
              max="21"
              required
              value={goals.cardio_sessions_target}
              onChange={(event) =>
                setGoals((current) => ({
                  ...current,
                  cardio_sessions_target: Number(event.target.value),
                }))
              }
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="text-xs text-zinc-400">Cardio (minutos/semana)</span>
            <input
              type="number"
              min="0"
              max="10080"
              step="5"
              required
              value={goals.cardio_minutes_target}
              onChange={(event) =>
                setGoals((current) => ({
                  ...current,
                  cardio_minutes_target: Number(event.target.value),
                }))
              }
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>
        </div>
        <button
          type="submit"
          disabled={savingGoals || loading}
          className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          {savingGoals ? 'Salvando...' : 'Salvar metas'}
        </button>
      </form>

      <section className="space-y-3">
        <h3 className="font-semibold">Progresso da semana</h3>
        <Suspense fallback={<p className="text-sm text-zinc-500">Carregando modelo muscular...</p>}>
          <MuscleViewer3D
            summary={summary}
            selectedSubgroup={selectedSubgroup}
            onSelect={(key) => {
              setSelectedSubgroup(key)
              const subgroup = findSubgroup(key)
              // Exercícios do catálogo já definem o músculo; só ajusta ao cadastrar um novo.
              if (subgroup && (isNewExercise || !exercise.exercise_id)) {
                setExercise((current) => ({
                  ...current,
                  muscle_group: subgroup.muscleGroup,
                  muscle_subgroup: subgroup.key,
                }))
              }
            }}
          />
        </Suspense>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {summary.muscles.flatMap((muscle) =>
            muscle.subgroups.map((subgroup) => {
              const progress = subgroup.target > 0 ? Math.min((subgroup.sets / subgroup.target) * 100, 100) : 0
              return (
                <article key={subgroup.key} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-2">
                  <div className="flex justify-between gap-2 text-sm">
                    <span className="font-medium">{subgroup.label}</span>
                    <span className="text-zinc-400">
                      {subgroup.sets} / {subgroup.target || '—'} séries
                    </span>
                  </div>
                  <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                    <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${progress}%` }} />
                  </div>
                  {subgroup.target === 0 && <p className="text-[11px] text-zinc-500">Defina uma meta semanal.</p>}
                </article>
              )
            })
          )}
          <article className="bg-cyan-950/40 border border-cyan-900/70 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm font-medium">
              <Activity className="w-4 h-4 text-cyan-300" />
              Cardio
            </div>
            <p className="text-sm text-zinc-300">
              {summary.cardioSessions} / {goals.cardio_sessions_target || '—'} sessões ·{' '}
              {summary.cardioMinutes} / {goals.cardio_minutes_target || '—'} min
            </p>
            <div className="space-y-1.5">
              <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-cyan-400 rounded-full"
                  style={{
                    width: `${
                      goals.cardio_minutes_target > 0
                        ? Math.min((summary.cardioMinutes / goals.cardio_minutes_target) * 100, 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className="h-2 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-sky-400 rounded-full"
                  style={{
                    width: `${
                      goals.cardio_sessions_target > 0
                        ? Math.min((summary.cardioSessions / goals.cardio_sessions_target) * 100, 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
            </div>
            <p className="text-[11px] text-zinc-500">Progresso: minutos e número de sessões</p>
          </article>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={addExercise} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Dumbbell className="w-4 h-4 text-emerald-400" />
            <h3 className="font-semibold">Registrar exercício</h3>
          </div>
          <p className="text-xs text-zinc-500">
            Cada linha representa uma série e pode ter repetições e carga diferentes.
          </p>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Exercício</span>
            <ExerciseSelect
              exercises={exercises}
              value={exercise.exercise_id}
              onChange={selectExercise}
              placeholder="Selecione um exercício"
              allowNew
              required
            />
          </label>
          {isNewExercise && (
            <div className="space-y-2">
              <label className="block space-y-1">
                <span className="text-xs text-zinc-400">Nome do novo exercício</span>
                <input
                  type="text"
                  required
                  maxLength="100"
                  autoFocus
                  value={exercise.exercise_name}
                  onChange={(event) => setExercise((current) => ({ ...current, exercise_name: event.target.value }))}
                  placeholder="Ex.: Supino inclinado com halteres"
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                />
              </label>
              {similarExercises.length > 0 && (
                <div className="bg-amber-950/40 border border-amber-900/70 rounded-lg p-2.5 space-y-2">
                  <p className="flex items-center gap-1.5 text-xs text-amber-300">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    Já existe(m) exercício(s) parecido(s). É algum destes?
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {similarExercises.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectExercise(item.id)}
                        className="text-xs bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 rounded-full px-2.5 py-1"
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          {selectedCatalogExercise && (
            <div className="bg-zinc-950 border border-zinc-800 rounded-lg p-2.5 text-xs space-y-1.5">
              <p className="text-zinc-400">
                {findSubgroup(selectedCatalogExercise.muscle_subgroup)?.label ||
                  muscleGroups.find(({ key }) => key === selectedCatalogExercise.muscle_group)?.label}
              </p>
              {lastSelectedSession ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-zinc-300">
                    Último ({formatDate(lastSelectedSession.performed_at)}):{' '}
                    {lastSelectedSession.sets
                      .map(({ count, reps, weight_kg }) => `${count > 1 ? `${count} × ` : ''}${reps}×${weight_kg}kg`)
                      .join(' / ')}
                  </span>
                  <button
                    type="button"
                    onClick={repeatLastSets}
                    className="flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
                  >
                    <Repeat className="w-3.5 h-3.5" />
                    Repetir séries
                  </button>
                </div>
              ) : progressLoading ? (
                <p className="text-zinc-500">Carregando último registro...</p>
              ) : (
                <p className="text-zinc-500">Primeiro registro deste exercício.</p>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            {isNewExercise && (
              <>
                <label className="space-y-1">
                  <span className="text-xs text-zinc-400">Grupo muscular</span>
                  <select
                    value={exercise.muscle_group}
                    onChange={(event) => {
                      const subgroups = getMuscleSubgroups(event.target.value)
                      setExercise((current) => ({
                        ...current,
                        muscle_group: event.target.value,
                        muscle_subgroup: subgroups[0]?.key || null,
                      }))
                      setSelectedSubgroup(subgroups[0]?.key || '')
                    }}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                  >
                    {muscleGroups.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-zinc-400">Subgrupo muscular</span>
                  <select
                    value={exercise.muscle_subgroup}
                    onChange={(event) => {
                      setExercise((current) => ({ ...current, muscle_subgroup: event.target.value }))
                      setSelectedSubgroup(event.target.value)
                    }}
                    className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                  >
                    {getMuscleSubgroups(exercise.muscle_group).map(({ key, label }) => (
                      <option key={key} value={key}>{label}</option>
                    ))}
                  </select>
                </label>
              </>
            )}
            <label className="space-y-1">
              <span className="text-xs text-zinc-400">Data</span>
              <input
                type="date"
                required
                value={selectedDate}
                onChange={(event) => changeSelectedDate(event.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
              />
            </label>
          </div>
          <div className="space-y-2">
            <div className="grid grid-cols-[auto_1fr_1fr_auto] gap-2 items-center text-xs text-zinc-500">
              <span>Série</span>
              <span>Repetições</span>
              <span>Carga (kg)</span>
              <span className="w-9" />
            </div>
            {exercise.sets.map((set, index) => (
              <div key={index} className="grid grid-cols-[auto_1fr_1fr_auto] gap-2 items-center">
                <span className="w-9 text-center text-xs text-zinc-500">{index + 1}</span>
                <input
                  type="number"
                  min="1"
                  max="100"
                  required
                  aria-label={`Repetições da série ${index + 1}`}
                  value={set.reps}
                  onChange={(event) => updateSet(index, 'reps', event.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                />
                <input
                  type="number"
                  min="0"
                  max="1000"
                  step="0.5"
                  required
                  aria-label={`Carga da série ${index + 1} em kg`}
                  value={set.weight_kg}
                  onChange={(event) => updateSet(index, 'weight_kg', event.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
                />
                <button
                  type="button"
                  onClick={() => removeSet(index)}
                  disabled={exercise.sets.length === 1}
                  aria-label={`Remover série ${index + 1}`}
                  className="w-9 p-2 text-zinc-500 hover:text-rose-400 disabled:opacity-30 disabled:hover:text-zinc-500"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={addSet}
              disabled={exercise.sets.length >= 30}
              className="text-sm text-emerald-400 hover:text-emerald-300 disabled:opacity-50"
            >
              + Adicionar série
            </button>
          </div>
          <button
            type="submit"
            disabled={saving || loading}
            className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
          >
            {saving ? 'Salvando...' : 'Registrar série(s)'}
          </button>
        </form>

        <form onSubmit={addCardio} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-cyan-300" />
            <h3 className="font-semibold">Registrar cardio</h3>
          </div>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-400">Atividade</span>
            <input
              type="text"
              required
              maxLength="100"
              value={cardio.activity_name}
              onChange={(event) => setCardio((current) => ({ ...current, activity_name: event.target.value }))}
              placeholder="Ex.: Corrida"
              className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="text-xs text-zinc-400">Duração (minutos)</span>
              <input
                type="number"
                min="1"
                max="1440"
                required
                value={cardio.duration_minutes}
                onChange={(event) => setCardio((current) => ({ ...current, duration_minutes: Number(event.target.value) }))}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs text-zinc-400">Data</span>
              <input
                type="date"
                required
                value={selectedDate}
                onChange={(event) => changeSelectedDate(event.target.value)}
                className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
              />
            </label>
          </div>
          <button
            type="submit"
            disabled={saving || loading}
            className="bg-cyan-700 hover:bg-cyan-600 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
          >
            {saving ? 'Salvando...' : 'Registrar cardio'}
          </button>
        </form>
      </div>

      <Suspense fallback={<p className="text-sm text-zinc-500">Carregando progressão...</p>}>
        <ExerciseProgress
          exercises={exercises}
          exerciseId={progressExerciseId}
          onExerciseChange={setProgressExerciseId}
          entries={progressExerciseId ? progressEntries : []}
          loading={progressLoading}
        />
      </Suspense>

      <ExerciseCatalog
        exercises={exercises}
        onChanged={refreshAfterCatalogChange}
        onError={setError}
        onNotice={setNotice}
      />

      <section className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800">
          <h3 className="font-semibold">Exercícios registrados nesta semana</h3>
        </div>
        {loading ? (
          <p className="p-4 text-sm text-zinc-500">Carregando treinos...</p>
        ) : groupedEntries.length === 0 ? (
          <p className="p-4 text-sm text-zinc-500">Nenhum exercício registrado nesta semana.</p>
        ) : (
          <div className="divide-y divide-zinc-800">
            {groupedEntries.map((session) => {
              const previous = getPreviousEntry(session)
              const group = muscleGroups.find(({ key }) => key === session.muscle_group)
              const subgroup = findSubgroup(session.muscle_subgroup)
              const formatSets = (sets) => sets
                .map(({ count, reps, weight_kg }) =>
                  `${count > 1 ? `${count} × ` : ''}${reps} reps · ${weight_kg} kg`
                )
                .join(' / ')
              return (
                <div key={session.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium">{session.exercise_name}</p>
                    <p className="text-xs text-zinc-400">
                      {subgroup?.label || group?.label} · {formatDate(session.performed_at)} ·{' '}
                      {session.sets_count} série(s): {formatSets(session.sets)}
                    </p>
                    {previous && (
                      <p className="text-[11px] text-zinc-500 mt-1">
                        Registro anterior ({formatDate(previous.performed_at)}): {formatSets(previous.sets)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => removeExerciseSession(session)}
                    className="p-2 text-zinc-500 hover:text-rose-400"
                    aria-label={`Remover registro de ${session.exercise_name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </section>

      <section className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-800">
          <h3 className="font-semibold">Cardio registrado nesta semana</h3>
        </div>
        {loading ? (
          <p className="p-4 text-sm text-zinc-500">Carregando cardio...</p>
        ) : cardioEntries.length === 0 ? (
          <p className="p-4 text-sm text-zinc-500">Nenhuma sessão de cardio registrada nesta semana.</p>
        ) : (
          <div className="divide-y divide-zinc-800">
            {cardioEntries.map((entry) => (
              <div key={entry.id} className="px-4 py-3 flex items-center justify-between gap-3">
                <p className="text-sm">
                  {entry.activity_name} · {formatDate(entry.performed_at)} · {entry.duration_minutes} min
                </p>
                <button
                  type="button"
                  onClick={() => removeEntry('cardio_entries', entry.id)}
                  className="p-2 text-zinc-500 hover:text-rose-400"
                  aria-label={`Remover cardio: ${entry.activity_name}`}
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
