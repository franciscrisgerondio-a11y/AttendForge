import { initializeApp } from 'firebase/app'
import {
  initializeAuth,
  browserSessionPersistence,
  inMemoryPersistence,
  browserPopupRedirectResolver,
  GoogleAuthProvider,
  signInWithPopup,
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
  login: async () => (await signInWithPopup(auth, provider)).user,
  logout: () => signOut(auth),
  ready: () => auth.authStateReady(),
}
