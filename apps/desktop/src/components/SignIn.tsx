import { authMessage } from '@rumo/core/authErrors'
import {
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from 'firebase/auth'
import { useState, type FormEvent } from 'react'
import { firebase } from '../lib/firebase'

type Mode = 'sign-in' | 'sign-up'

export function SignIn() {
  const [mode, setMode] = useState<Mode>('sign-in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState<{ text: string; error: boolean } | null>(null)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    if (!firebase) return
    setBusy(true)
    setMessage(null)
    try {
      if (mode === 'sign-in') await signInWithEmailAndPassword(firebase.auth, email.trim(), password)
      else await createUserWithEmailAndPassword(firebase.auth, email.trim(), password)
    } catch (error) {
      setMessage({ text: authMessage(error), error: true })
    } finally {
      setBusy(false)
    }
  }

  const resetPassword = async () => {
    if (!firebase) return
    if (!email.trim()) {
      setMessage({ text: 'Enter your email first.', error: true })
      return
    }
    try {
      await sendPasswordResetEmail(firebase.auth, email.trim())
      setMessage({ text: 'Check your inbox for a reset link.', error: false })
    } catch (error) {
      setMessage({ text: authMessage(error), error: true })
    }
  }

  return (
    <div className="auth-screen">
      <form className="auth-card" onSubmit={submit}>
        <h1>Rumo</h1>
        <p className="auth-lead">{mode === 'sign-in' ? 'Sign in to sync your tasks.' : 'Create your account.'}</p>

        <label className="field">
          <span>Email</span>
          <input
            autoComplete="email"
            autoFocus
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            value={email}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <input
            autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
            minLength={6}
            onChange={(event) => setPassword(event.target.value)}
            type="password"
            value={password}
          />
        </label>

        {message && (
          <p className={`auth-message${message.error ? ' is-error' : ''}`} role={message.error ? 'alert' : 'status'}>
            {message.text}
          </p>
        )}

        <button className="primary-button auth-submit" disabled={busy || !email || !password} type="submit">
          {mode === 'sign-in' ? 'Sign in' : 'Create account'}
        </button>

        <div className="auth-links">
          <button
            onClick={() => {
              setMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')
              setMessage(null)
            }}
            type="button"
          >
            {mode === 'sign-in' ? 'Create an account' : 'I already have an account'}
          </button>
          {mode === 'sign-in' && (
            <button onClick={resetPassword} type="button">
              Forgot password?
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
