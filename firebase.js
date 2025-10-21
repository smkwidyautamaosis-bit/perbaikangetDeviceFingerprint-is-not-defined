/**
 * File: firebase.js
 * Deskripsi: Konfigurasi dan inisialisasi layanan Firebase.
 * Versi: 2.0 (Stabil dengan v8 compatibility)
 */

// Konfigurasi Firebase App
const firebaseConfig = {
  apiKey: "AIzaSyAodmopl3oUuK7j_DqvJwV4-7cY5p-GxQw",
  authDomain: "jadwaldata-e3e1e.firebaseapp.com",
  databaseURL: "https://jadwaldata-e3e1e-default-rtdb.firebaseio.com",
  projectId: "jadwaldata-e3e1e",
  storageBucket: "jadwaldata-e3e1e.appspot.com",
  messagingSenderId: "249517821717",
  appId: "1:249517821717:web:359d7916c8f47feda4e31c",
  measurementId: "G-WKZNYLSG3C"
};

// Inisialisasi Firebase
const app = firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();

// Inisialisasi layanan lain sebagai variabel global agar mudah diakses
// Ini akan berhasil selama firebase-auth.js dimuat di HTML sebelum file ini.
const auth = firebase.auth();

// Membuat variabel global untuk timestamp server
const serverTimestamp = firebase.firestore.FieldValue.serverTimestamp;

