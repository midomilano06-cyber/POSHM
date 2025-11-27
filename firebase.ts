import firebase from 'firebase/app';
import 'firebase/firestore';

// REMPLACER CECI PAR VOS PROPRES CLES FIREBASE (Console > Paramètres du projet > Général)
const firebaseConfig = {
  apiKey: "AIzaSy...VOTRE_API_KEY",
  authDomain: "votre-projet.firebaseapp.com",
  projectId: "votre-projet-id",
  storageBucket: "votre-projet.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef"
};

// Initialisation de Firebase
if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}

// Export de l'instance Firestore pour l'utiliser partout
export const db = firebase.firestore();

// Activation de la persistance hors ligne (cache)
try {
  db.enablePersistence({ synchronizeTabs: true });
} catch (err) {
  // Fallback si déjà initialisé ou non supporté
  console.log("Firestore persistence initialized error or already active", err);
}

export default firebase;