import { SignIn } from './components/SignIn'
import { WindowControls } from './components/WindowControls'
import { useAuth } from './hooks/useAuth'
import { isFirebaseConfigured } from './lib/firebase'
import Workspace from './Workspace'

export default function App() {
  return (
    <>
      <Screen />
      <WindowControls />
    </>
  )
}

function Screen() {
  const user = useAuth()

  if (!isFirebaseConfigured) {
    return (
      <div className="auth-screen">
        <div className="auth-card">
          <h1>Rumo</h1>
          <p className="auth-lead">
            Firebase isn’t configured. Copy <code>.env.example</code> to <code>.env.local</code>, fill in your
            project’s keys and restart the app.
          </p>
        </div>
      </div>
    )
  }

  // undefined: the saved session is still being restored
  if (user === undefined) return <div className="auth-screen" />
  if (user === null) return <SignIn />
  return <Workspace key={user.uid} user={user} />
}
