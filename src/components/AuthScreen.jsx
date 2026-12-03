import { useState } from 'react'
import { supabase } from '../lib/supabase'

export default function AuthScreen() {
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setMessage('')
    setSaving(true)

    try {
      if (mode === 'signup') {
        const { data, error: signUpError } = await supabase.auth.signUp({ email, password })
        if (signUpError) throw signUpError

        if (!data.session) {
          setMessage('Conta criada. Confirme seu e-mail e depois entre.')
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password })
        if (signInError) throw signInError
      }
    } catch (requestError) {
      setError(requestError.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 flex items-center justify-center p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-4"
      >
        <div>
          <h1 className="text-xl font-bold">Controle de Macros</h1>
          <p className="text-sm text-zinc-400 mt-1">
            Entre para acessar seus registros privados.
          </p>
        </div>

        <label className="block space-y-1">
          <span className="text-xs text-zinc-400">E-mail</span>
          <input
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
          />
        </label>

        <label className="block space-y-1">
          <span className="text-xs text-zinc-400">Senha</span>
          <input
            type="password"
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            minLength={6}
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="w-full bg-zinc-950 border border-zinc-700 rounded-lg px-3 py-2 text-sm"
          />
        </label>

        {message && <p className="text-sm text-emerald-400">{message}</p>}
        {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="w-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white text-sm font-medium px-4 py-2 rounded-lg"
        >
          {saving ? 'Aguarde...' : mode === 'signup' ? 'Criar conta' : 'Entrar'}
        </button>

        <button
          type="button"
          onClick={() => {
            setMode((current) => (current === 'signin' ? 'signup' : 'signin'))
            setError('')
            setMessage('')
          }}
          className="w-full text-sm text-zinc-400 hover:text-zinc-200"
        >
          {mode === 'signup' ? 'Já tenho uma conta' : 'Criar uma conta'}
        </button>
      </form>
    </main>
  )
}
