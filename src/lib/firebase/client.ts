"use client";

import { getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { getPublicFirebaseEnv } from "@/config/public-env";
import { emulatorProjectId } from "@/lib/firebase/emulator-safety";

const emulatorConfigured = new WeakSet<Auth>();

export function getClientAuth() {
  const env = getPublicFirebaseEnv();
  const app = getApps()[0] ?? initializeApp({
    apiKey: env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST ? emulatorProjectId : env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    appId: env.NEXT_PUBLIC_FIREBASE_APP_ID,
    storageBucket: env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  });
  const auth = getAuth(app);
  if (process.env.NODE_ENV !== "production" && env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST && !emulatorConfigured.has(auth)) {
    connectAuthEmulator(auth, `http://${env.NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST}`, { disableWarnings: true });
    emulatorConfigured.add(auth);
  }
  return auth;
}
