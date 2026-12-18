import { loadEnv } from "vite";

const requiredKeys = [
  "VITE_FIREBASE_API_KEY",
  "VITE_FIREBASE_AUTH_DOMAIN",
  "VITE_FIREBASE_PROJECT_ID",
  "VITE_FIREBASE_STORAGE_BUCKET",
  "VITE_FIREBASE_MESSAGING_SENDER_ID",
  "VITE_FIREBASE_APP_ID"
];
const env = loadEnv("production", process.cwd(), "VITE_");
const missingKeys = requiredKeys.filter((key) => !env[key]?.trim());

if (missingKeys.length > 0) {
  console.error(`Firebase-Konfiguration fehlt: ${missingKeys.join(", ")}. Bitte .env.local aus .env.example erstellen und ausfüllen.`);
  process.exitCode = 1;
}
