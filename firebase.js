import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getStorage } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-storage.js";

export const firebaseConfig = {
  apiKey: "AIzaSyDTIBcuEZ1lAs_DcwO7enmF4w3fqs6xl4g",
  authDomain: "asansafar-696cc.firebaseapp.com",
  projectId: "asansafar-696cc",
  storageBucket: "asansafar-696cc.firebasestorage.app",
  messagingSenderId: "150672779494",
  appId: "1:150672779494:web:a8079dfca5964c8601b327",
  measurementId: "G-G1VF2VZ53M"
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);