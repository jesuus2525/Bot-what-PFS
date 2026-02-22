import { db } from './database.js';

export async function handleMessage(socket: any, msg: any) {
    const from = msg.key.remoteJid; // ID del usuario (ej: 57315... @s.whatsapp.net)
    const text = (msg.message?.conversation || msg.message?.extendedTextMessage?.text || "").trim();

    console.log(`🤖 Procesando: "${text}" de ${from}`);

    try {
        const userRef = db.collection('clientes').doc(from);
        const userDoc = await userRef.get();

        // --- CASO 1: USUARIO NUEVO ---
        if (!userDoc.exists) {
            console.log("🆕 Usuario nuevo. Registrando...");
            await socket.sendMessage(from, { text: "¡Hola! Bienvenido. ¿Cómo te llamas?" });
            await userRef.set({ 
                telefono: from, 
                estado: 'ESPERANDO_NOMBRE', 
                fecha: new Date().toISOString() 
            });
            return;
        }

        const userData = userDoc.data();
        console.log(`📂 Estado en DB: ${userData?.estado}`);

        // --- CASO 2: SEGUIR EL FLUJO ---
        switch (userData?.estado) {
            case 'ESPERANDO_NOMBRE':
                await userRef.update({ nombre: text, estado: 'MENU_PRINCIPAL' });
                await socket.sendMessage(from, { 
                    text: `¡Un placer, ${text}! Selecciona una opción:\n\n1. Productos\n2. Servicios\n3. Asesor` 
                });
                break;

            case 'MENU_PRINCIPAL': 
                if (text === '1') {
                    await socket.sendMessage(from, { text: "Mostrando catálogo..." });
                } else {
                    await socket.sendMessage(from, { text: "Por favor, elige 1, 2 o 3." });
                }
                break;
                
            default:
                console.log("⚠️ Estado no reconocido, devolviendo al menú.");
                await userRef.update({ estado: 'MENU_PRINCIPAL' });
        }
    } catch (error) {
        console.error("❌ Error interno en bot.ts:", error);
    }
}