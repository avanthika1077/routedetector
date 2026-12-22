import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const loginWithGooglePopup = () => signInWithPopup(firebaseAuth, googleProvider);
export const loginWithEmail = (email: string, password: string) =>
  signInWithEmailAndPassword(firebaseAuth, email, password);
export const registerWithEmail = async (name: string, email: string, password: string) => {
  const cred = await createUserWithEmailAndPassword(firebaseAuth, email, password);
  if (name.trim()) {
    await updateProfile(cred.user, { displayName: name.trim() });
  }
  return cred;
};
export const requestPasswordReset = (email: string) => sendPasswordResetEmail(firebaseAuth, email);
export const logoutFirebase = () => signOut(firebaseAuth);
