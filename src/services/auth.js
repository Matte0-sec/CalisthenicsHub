import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile as updateAuthProfile
} from "firebase/auth";
import { doc, getDoc, runTransaction, serverTimestamp, updateDoc } from "firebase/firestore";
import { auth, db } from "../firebase.js";

const profileInitializations = new Map();

export function subscribeToAuth(callback) {
  return onAuthStateChanged(auth, callback);
}

export async function ensureUserProfile(user) {
  const pendingInitialization = profileInitializations.get(user.uid);
  if (pendingInitialization) return pendingInitialization;

  const profileRef = doc(db, "users", user.uid);
  const initialization = getDoc(profileRef).then((snapshot) => {
    if (snapshot.exists()) return snapshot.data();
    return runTransaction(db, async (transaction) => {
      const currentSnapshot = await transaction.get(profileRef);
      if (currentSnapshot.exists()) return currentSnapshot.data();
      const profile = {
        displayName: user.displayName || user.email?.split("@")[0] || "Athlet",
        avatarPath: null,
        groupId: null,
        achievedSkillIds: [],
        lastAchievedSkillId: null,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        skillUpdatedAt: serverTimestamp()
      };
      transaction.set(profileRef, profile);
      return profile;
    });
  });
  const sharedInitialization = initialization.finally(() => {
    if (profileInitializations.get(user.uid) === sharedInitialization) {
      profileInitializations.delete(user.uid);
    }
  });
  profileInitializations.set(user.uid, sharedInitialization);
  return sharedInitialization;
}

export async function register(email, password, displayName) {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  await updateAuthProfile(credential.user, { displayName });
  await ensureUserProfile(credential.user);
  await updateDoc(doc(db, "users", credential.user.uid), {
    displayName,
    updatedAt: serverTimestamp()
  });
  return credential.user;
}

export async function login(email, password) {
  const credential = await signInWithEmailAndPassword(auth, email, password);
  await ensureUserProfile(credential.user);
  return credential.user;
}

export function logout() {
  return signOut(auth);
}

export function sendPasswordReset(email) {
  return sendPasswordResetEmail(auth, email);
}
