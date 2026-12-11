import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as firebaseSignOut,
} from "firebase/auth";

export function subscribeAuthState(auth, callback) {
  return onAuthStateChanged(auth, callback);
}

export async function completeRedirectSignIn(auth) {
  try {
    return await getRedirectResult(auth);
  } catch (err) {
    console.warn("Redirect sign-in check:", err?.code || err?.message);
    return null;
  }
}

export async function signInWithGoogleOnly(auth, googleProvider) {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (err) {
    if (
      err?.code === "auth/popup-blocked" ||
      err?.code === "auth/operation-not-supported-in-this-environment"
    ) {
      await signInWithRedirect(auth, googleProvider);
      return null;
    }
    throw err;
  }
}

export async function signOutUser(auth) {
  await firebaseSignOut(auth);
}
