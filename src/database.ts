import admin from 'firebase-admin';
import fs from 'fs';
console.clear(); // Esto limpia todo el texto previo en la terminal
const serviceAccountPath = './serviceAccountKey.json';

if (!admin.apps.length) {
    if (fs.existsSync(serviceAccountPath)) {
        const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, 'utf8'));
        admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });
        console.log("✅ Firebase vinculado.");
    }
}

export const db = admin.firestore();