import { useState } from 'react'
import { Check, GitMerge, ListChecks, Pencil, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { findSubgroup, getMuscleSubgroups, muscleGroups } from '../utils/training'
import ExerciseSelect from './ExerciseSelect'

function friendlyError(error) {
  if (error?.code === '23505') return 'Já existe um exercício com esse nome.'
  if (error?.code === '23503') return 'Este exercício tem registros; mescle-o com outro em vez de excluir.'
  return error?.message || 'Não foi possível salvar.'
}

export default function ExerciseCatalog({ exercises, onChanged, onError, onNotice }) {
  const [editing, setEditing] = useState(null)
  const [merging, setMerging] = useState(null)
  const [busy, setBusy] = useState(false)

  async function run(action, successMessage) {
    setBusy(true)
    onError('')
    onNotice('')
    const { error } = await action()
    if (error) {
      onError(friendlyError(error))
    } else {
      setEditing(null)
      setMerging(null)
      onNotice(successMessage)
      await onChanged()
    }
    setBusy(false)
  }

  function saveEdit(event) {
    event.preventDefault()
    run(
      () =>
        supabase.rpc('update_exercise', {
          p_exercise_id: editing.id,
          p_name: editing.name.trim(),
          p_muscle_group: editing.muscle_group,
          p_muscle_subgroup: editing.muscle_subgroup || null,
        }),
      'Exercício atualizado (registros anteriores também).'
    )
  }

  function confirmMerge(source) {
    const target = exercises.find((exercise) => exercise.id === merging.targetId)
    if (!target) return
    const ok = window.confirm(
      `Mover todos os registros de "${source.name}" para "${target.name}" e excluir "${source.name}"?`
    )
    if (!ok) return
    run(
      () => supabase.rpc('merge_exercises', { p_source_id: source.id, p_target_id: target.id }),
      `"${source.name}" mesclado em "${target.name}".`
    )
  }

  function remove(exercise) {
    if (!window.confirm(`Excluir "${exercise.name}" do catálogo?`)) return
    run(() => supabase.from('exercises').delete().eq('id', exercise.id), 'Exercício excluído.')
  }

  return (
    <details className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden group">
      <summary className="px-4 py-3 cursor-pointer flex items-center gap-2 select-none">
        <ListChecks className="w-4 h-4 text-sky-400" />
        <span className="font-semibold">Meus exercícios</span>
        <span className="text-xs text-zinc-500">({exercises.length})</span>
        <span className="text-xs text-zinc-500 ml-auto">renomear, mesclar duplicados ou excluir</span>
      </summary>

      {exercises.length === 0 ? (
        <p className="px-4 pb-4 text-sm text-zinc-500">
          Nenhum exercício cadastrado. Cadastre ao registrar um exercício.
        </p>
      ) : (
        <div className="divide-y divide-zinc-800 border-t border-zinc-800">
          {muscleGroups.map(({ key, label }) => {
            const items = exercises.filter((exercise) => exercise.muscle_group === key)
            if (!items.length) return null
            return (
              <div key={key}>
                <p className="px-4 pt-3 pb-1 text-xs uppercase tracking-wider text-zinc-500">{label}</p>
                {items.map((exercise) => {
                  const count = exercise.training_entries?.[0]?.count ?? 0
                  const subgroup = findSubgroup(exercise.muscle_subgroup)

                  if (editing?.id === exercise.id) {
                    return (
                      <form
                        key={exercise.id}
                        onSubmit={saveEdit}
                        className="px-4 py-2 grid grid-cols-1 sm:grid-cols-[2fr_1fr_1fr_auto] gap-2 items-center"
                      >
                        <input
                          type="text"
                          required
                          maxLength="100"
                          aria-label="Nome do exercício"
                          value={editing.name}
                          onChange={(event) => setEditing((current) => ({ ...current, name: event.target.value }))}
                          className="bg-zinc-950 border border-emerald-600 rounded-lg px-3 py-1.5 text-sm"
                        />
                        <select
                          aria-label="Grupo muscular"
                          value={editing.muscle_group}
                          onChange={(event) =>
                            setEditing((current) => ({
                              ...current,
                              muscle_group: event.target.value,
                              muscle_subgroup: getMuscleSubgroups(event.target.value)[0]?.key || null,
                            }))
                          }
                          className="bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm"
                        >
                          {muscleGroups.map((group) => (
                            <option key={group.key} value={group.key}>{group.label}</option>
                          ))}
                        </select>
                        <select
                          aria-label="Subgrupo muscular"
                          value={editing.muscle_subgroup || ''}
                          onChange={(event) =>
                            setEditing((current) => ({ ...current, muscle_subgroup: event.target.value }))
                          }
                          className="bg-zinc-950 border border-zinc-700 rounded-lg px-2 py-1.5 text-sm"
                        >
                          {getMuscleSubgroups(editing.muscle_group).map((item) => (
                            <option key={item.key} value={item.key}>{item.label}</option>
                          ))}
                        </select>
                        <div className="flex gap-1">
                          <button
                            type="submit"
                            disabled={busy}
                            className="p-2 bg-emerald-600 hover:bg-emerald-500 rounded-lg text-white"
                            aria-label="Salvar"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditing(null)}
                            className="p-2 bg-zinc-800 hover:bg-zinc-700 rounded-lg"
                            aria-label="Cancelar"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </form>
                    )
                  }

                  return (
                    <div key={exercise.id} className="px-4 py-2 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-sm">{exercise.name}</p>
                          <p className="text-[11px] text-zinc-500">
                            {subgroup?.label || label} · {count} série(s) registrada(s)
                          </p>
                        </div>
                        <div className="flex items-center">
                          <button
                            type="button"
                            onClick={() => {
                              setMerging(null)
                              setEditing({
                                id: exercise.id,
                                name: exercise.name,
                                muscle_group: exercise.muscle_group,
                                muscle_subgroup: exercise.muscle_subgroup,
                              })
                            }}
                            className="p-2 text-zinc-400 hover:text-zinc-100"
                            aria-label={`Editar ${exercise.name}`}
                            title="Renomear / mudar grupo"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(null)
                              setMerging(merging?.sourceId === exercise.id ? null : { sourceId: exercise.id, targetId: '' })
                            }}
                            className="p-2 text-zinc-400 hover:text-sky-300"
                            aria-label={`Mesclar ${exercise.name} em outro exercício`}
                            title="Mesclar em outro exercício"
                          >
                            <GitMerge className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => remove(exercise)}
                            disabled={count > 0 || busy}
                            className="p-2 text-zinc-400 hover:text-rose-400 disabled:opacity-30 disabled:hover:text-zinc-400"
                            aria-label={`Excluir ${exercise.name}`}
                            title={count > 0 ? 'Tem registros: use mesclar' : 'Excluir'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                      {merging?.sourceId === exercise.id && (
                        <div className="flex flex-wrap items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-lg p-2">
                          <span className="text-xs text-zinc-400">Mover registros para</span>
                          <div className="flex-1 min-w-[180px]">
                            <ExerciseSelect
                              exercises={exercises}
                              excludeId={exercise.id}
                              value={merging.targetId}
                              onChange={(targetId) => setMerging((current) => ({ ...current, targetId }))}
                              placeholder="Escolha o exercício correto"
                            />
                          </div>
                          <button
                            type="button"
                            disabled={!merging.targetId || busy}
                            onClick={() => confirmMerge(exercise)}
                            className="text-sm bg-sky-700 hover:bg-sky-600 disabled:opacity-50 text-white px-3 py-1.5 rounded-lg"
                          >
                            Mesclar
                          </button>
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )
          })}
        </div>
      )}
    </details>
  )
}
