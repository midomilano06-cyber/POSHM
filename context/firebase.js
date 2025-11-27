// firebase.ts
import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAnalytics } from "firebase/analytics";

const firebaseConfig = {
  apiKey: "AIzaSyDxmPIMsq4BEECTijxDGK1VNqe4012aeyQ",
  authDomain: "pos-hm.firebaseapp.com",
  projectId: "pos-hm",
  storageBucket: "pos-hm.firebasestorage.app",
  messagingSenderId: "858580187850",
  appId: "1:858580187850:web:1772eabf1f563291be9233",
  measurementId: "G-20G4MFFKPM"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

// Export Firestore database for use in StoreProvider
export const db = getFirestore(app);
