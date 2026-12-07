import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.5/firebase-app.js";
import {
  getAuth, createUserWithEmailAndPassword, signInWithEmailAndPassword,
  signOut, onAuthStateChanged, updateProfile
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-auth.js";
import {
  getFirestore, collection, doc, addDoc, getDocs, getDoc, setDoc,
  updateDoc, deleteDoc, query, where, orderBy, serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-firestore.js";
import {
  getStorage, ref, uploadBytes, getDownloadURL
} from "https://www.gstatic.com/firebasejs/10.12.5/firebase-storage.js";

// Конфигурация проекта Firebase заполняется значениями из Firebase Console.
export const firebaseConfig = {
  apiKey: "AIzaSyDFu5_5Wyls9alsu5c5gPKqie17eV8Ni6w",
  authDomain: "playlog-4b329.firebaseapp.com",
  projectId: "playlog-4b329",
  storageBucket: "playlog-4b329.firebasestorage.app",
  messagingSenderId: "311876871618",
  appId: "1:311876871618:web:9797a2cdd367b4ba1ca25b"
};

export const ADMIN_EMAIL = "artemiipopov7@gmail.com";
export const isFirebaseConfigured = Object.values(firebaseConfig).every(
  (value) => value && !value.startsWith("YOUR_")
);

const app = isFirebaseConfigured ? initializeApp(firebaseConfig) : null;
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;
export const storage = app ? getStorage(app) : null;

export {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
  onAuthStateChanged, updateProfile, collection, doc, addDoc, getDocs,
  getDoc, setDoc, updateDoc, deleteDoc, query, where, orderBy,
  serverTimestamp, ref, uploadBytes, getDownloadURL
};
