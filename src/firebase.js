import { initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

const config = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

export const firebaseConfigured = Object.values(config).every((value) => typeof value === "string" && value.length > 0);

let auth;
let db;
let app;
let storagePromise;

if (firebaseConfigured) {
  app = initializeApp(config);
  auth = getAuth(app);
  db = getFirestore(app);

  if (import.meta.env.VITE_USE_EMULATORS === "true") {
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
}

export async function getStorageInstance() {
  if (!app) throw new Error("Firebase ist nicht konfiguriert.");
  if (!storagePromise) {
    storagePromise = import("firebase/storage").then(({ connectStorageEmulator, getStorage }) => {
      const storage = getStorage(app);
      if (import.meta.env.VITE_USE_EMULATORS === "true") {
        connectStorageEmulator(storage, "127.0.0.1", 9199);
      }
      return storage;
    }).catch((error) => {
      storagePromise = undefined;
      throw error;
    });
  }
  return storagePromise;
}

export { auth, db };
