import { initializeApp, getApps } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import {
  firebaseConfig,
  isFirebaseConfigured,
  missingFirebaseEnvKeys,
} from './firebaseConfig.js';

let app = null;
let db = null;
let firebaseInitError = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    db = getFirestore(app);
  } catch (err) {
    firebaseInitError = err?.message || 'Failed to initialize Firebase Firestore.';
  }
}

export {
  app,
  db,
  firebaseInitError,
  isFirebaseConfigured,
  missingFirebaseEnvKeys,
};
