import admin from 'firebase-admin';
import { readFileSync } from 'fs';

// Cargamos la llave de Firebase
const serviceAccount = JSON.parse(
    readFileSync('./serviceAccountKey.json', 'utf8')
);

admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});
export const db = admin.firestore();

/**
 * Verifica si un usuario ya existe o lo crea si es nuevo
 * @param phone Número de WhatsApp del cliente
 */
export const checkUserStatus = async (phone: string) => {
    const userRef = db.collection('clientes').doc(phone);
    const doc = await userRef.get();

    if (!doc.exists) {
        // ES CLIENTE NUEVO: Lo registramos
        await userRef.set({
            telefono: phone,
            fechaRegistro: new Date().toISOString(),
            estado: 'nuevo'
        });
        return { isNew: true };
    } else {
        // ES CLIENTE ANTIGUO
        return { isNew: false, data: doc.data() };
    }
};
