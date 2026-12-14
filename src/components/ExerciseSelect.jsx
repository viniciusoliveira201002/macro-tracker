import { muscleGroups } from '../utils/training'

export const NEW_EXERCISE = '__new__'

// Select do catálogo de exercícios, agrupado por grupo muscular.
export default function ExerciseSelect({
  exercises,
  value,
  onChange,
  placeholder,
  allowNew = false,
  excludeId,
  required = false,
  id,
}) {
  return (
    <select
      id={id}
      required={required}
      value={value || ''}
      onChange={(event) => onChange(event.target.value)}
      className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
    >
      <option value="" disabled={required}>
        {placeholder}
      </option>
      {allowNew && <option value={NEW_EXERCISE}>+ Cadastrar novo exercício</option>}
      {muscleGroups.map(({ key, label }) => {
        const options = exercises.filter(
          (exercise) => exercise.muscle_group === key && exercise.id !== excludeId
        )
        if (!options.length) return null
        return (
          <optgroup key={key} label={label}>
            {options.map((exercise) => (
              <option key={exercise.id} value={exercise.id}>
                {exercise.name}
              </option>
            ))}
          </optgroup>
        )
      })}
    </select>
  )
}
