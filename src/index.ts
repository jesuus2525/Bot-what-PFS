// --- [INICIO DE IMPORTACIONES Y CONFIGURACIÓN] ---
import { handleMessage } from './bot.js';
import makeWASocket, { 
    useMultiFileAuthState, 
    DisconnectReason, 
    ConnectionState 
} from '@whiskeysockets/baileys';
import QRCode from 'qrcode-terminal';
import { Boom } from '@hapi/boom';
import pino from 'pino';
import fs from 'fs';

async function startBot() {
    // --- [CONFIGURACIÓN DE AUTENTICACIÓN] ---
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');

    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false, // Manejo manual para evitar duplicados
        browser: ["Ubuntu", "Chrome", "20.0.04"], 
    });

    // --- [LÓGICA DE VINCULACIÓN INTELIGENTE] ---
    // Definimos el número aquí. Si quieres usar QR, deja esta variable vacía ""
    const phoneNumber = "1234"; 

    if (!sock.authState.creds.registered) {
        if (phoneNumber && phoneNumber.length > 9) {
            // MODO CÓDIGO: Solo si hay un número válido
            setTimeout(async () => {
                try {
                    console.log(`\n--- VINCULANDO POR CÓDIGO AL NÚMERO: ${phoneNumber} ---`);
                    //const cleanNumber = phoneNumber.replace(/[^0-9]/g, '');
                    //const code = await sock.requestPairingCode(cleanNumber);
                    //console.log(`\n👉 TU CÓDIGO DE WHATSAPP ES: ${code}\n`);
                } catch (err) {
                    console.error("❌ Error al pedir código de vinculación:", err);
                }
            }, 3000); // Aumentamos a 3 segundos para dar estabilidad
        } else {
            // MODO QR: Solo se activará si no hay phoneNumber definido
            console.log("\n--- ESPERANDO CÓDIGO QR ---");
        }
    }

    sock.ev.on('creds.update', saveCreds);

    // --- [GESTIÓN DE ESTADOS DE CONEXIÓN] ---
    sock.ev.on('connection.update', (update: Partial<ConnectionState>) => {
        const { connection, lastDisconnect, qr } = update;

        // Solo generamos el QR si NO tenemos un número de teléfono configurado
        // Esto evita que el QR invalide la petición del código de emparejamiento
        if (qr && (!phoneNumber || phoneNumber.length < 5)) {
            console.clear();
            console.log('⚠️ SESIÓN NO DETECTADA');
            console.log('📱 ESCANEA EL QR PARA INICIAR SESIÓN:');
            QRCode.generate(qr, { small: true });
        }

        if (connection === 'close') {
            const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

            console.log(`🔌 Conexión cerrada. Razón: ${statusCode}`);

            if (shouldReconnect) {
                console.log("🔄 Intentando reconectar en 5 segundos...");
                setTimeout(() => startBot(), 5000);
            } else {
                console.log("❌ Sesión cerrada permanentemente. Limpiando datos...");
                try {
                    if (fs.existsSync('auth_info_baileys')) {
                        fs.rmSync('auth_info_baileys', { recursive: true, force: true });
                    }
                    console.log("✅ Datos borrados. Reiniciando...");
                    startBot();
                } catch (err) {
                    console.error("Error al limpiar sesión:", err);
                }
            }
        } else if (connection === 'open') {
            console.log('✅ ¡CONEXIÓN EXITOSA! El bot está en línea.');
        }
    });

    // --- [MANEJO DE MENSAJES ENTRANTES] ---
    sock.ev.on('messages.upsert', async (m) => {
        const msg = m.messages[0];
        if (!msg.message || msg.key.fromMe || msg.key.remoteJid === 'status@broadcast') return;

        try {
            await handleMessage(sock, msg);
        } catch (error) {
            console.error("❌ Error al procesar en bot.ts:", error);
        }
    });
}

startBot().catch(err => console.error("Error crítico:", err));