import { initializeApp } from 'firebase/app'
import {
  initializeAuth,
  browserSessionPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
  reauthenticateWithPopup,
  signOut,
} from 'firebase/auth'
const auth = initializeAuth(initializeApp(window.AF_CONFIGURATION), {
  persistence: [browserSessionPersistence, inMemoryPersistence],
  popupRedirectResolver: browserPopupRedirectResolver,
})
const provider = new GoogleAuthProvider()
provider.setCustomParameters({ prompt: 'select_account' })
window.afHosted = {
  auth,
  grant: async (scope) => {
    if (!['drive.file', 'calendar.events.owned', 'gmail.send'].includes(scope))
      throw Error('Invalid Google permission')
    const p = new GoogleAuthProvider()
    p.addScope('https://www.googleapis.com/auth/' + scope)
    const result = await reauthenticateWithPopup(auth.currentUser, p)
    const token = GoogleAuthProvider.credentialFromResult(result)?.accessToken
    if (!token) throw Error('Reconnect to Google.')
    return token
  },
  login: async () => {
    try {
      return (await signInWithPopup(auth, provider)).user
    } catch (e) {
      throw Error(
        {
          'auth/popup-blocked': 'Allow pop-ups for this site and select Continue with Google again.',
          'auth/popup-closed-by-user': 'Sign-in cancelled. Choose Continue with Google to retry.',
          'auth/network-request-failed': 'Reconnect and try signing in again.',
          'auth/unauthorized-domain': 'Sign-in is not enabled for this website. Contact your organizer.',
          'auth/operation-not-allowed': 'Google sign-in is not enabled. Contact your organizer.',
          'auth/too-many-requests': 'Sign-in is temporarily limited. Please try again later.',
        }[e.code] || 'Sign-in failed. Open this page in your regular browser and try again.',
      )
    }
  },
  logout: () => signOut(auth),
  ready: () => auth.authStateReady(),
}
