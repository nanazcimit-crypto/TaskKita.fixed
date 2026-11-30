// Impor Firebase versi kompatibel untuk Service Worker
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js');

// Inisialisasi Firebase di background
firebase.initializeApp({
  apiKey: "AzaSyBuGnWuOnxq4S2WUnwXc-ZbhZzjtkMPFy8",
  authDomain: "taskkita-99193.firebaseapp.com",
  projectId: "taskkita-99193",
  storageBucket: "taskkita-99193.appspot.com",
  messagingSenderId: "704969242694",
  appId: "1:704969242694:web:4f65907bad28fc72ab3247"
});

const messaging = firebase.messaging();