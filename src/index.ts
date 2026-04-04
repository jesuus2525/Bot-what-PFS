
import { handleMessage } from './bot.js';
import makeWASocket, { 
    useMultiFileAuthState, 
    DisconnectReason,
    fetchLatestBaileysVersion
} from '@whiskeysockets/baileys';
import QRCode from 'qrcode-terminal';
import pino from 'pino';
import fs from 'fs';

async function startBot() {
    const authFolder = 'session_whatsapp_new'; 
    const { state, saveCreds } = await useMultiFileAuthState(authFolder);
    const { version, isLatest  } = await fetchLatestBaileysVersion();
    const consoleLogOriginal = console.log;
    //____________________________________-
    // Mostramos en la terminal limpia qué versión trajo
    console.log(`🚀 Usando versión dinámica de WA Web: ${version.join('.')}`);
    console.log(`✅ ¿Es la versión más reciente de Meta?: ${isLatest}`);
//___________________________________________________
    // --- PARCHE PARA SILENCIAR LA BASURA DE BAILEYS ---
  // --- INICIO DEL FILTRO DE TERMINAL ---
const originalLog = console.log;
const originalInfo = console.info;

const silenciarBaileys = (...args: any[]) => {
    // Convertimos todo lo que intenta imprimirse a texto para analizarlo
    const mensaje = args.map(String).join(' ');
    
    // Si contiene las palabras clave de la basura de Baileys, lo bloqueamos
    if (mensaje.includes('Closing session:') || 
        mensaje.includes('SessionEntry') || 
        mensaje.includes('currentRatchet')) {
        return true; 
    }
    return false;
};

// Sobrescribimos las funciones de la consola
console.log = function (...args) {
    if (!silenciarBaileys(...args)) originalLog.apply(console, args);
};
console.info = function (...args) {
    if (!silenciarBaileys(...args)) originalInfo.apply(console, args);
};
//________________________________________________________-
    const sock = makeWASocket({
        version,
        auth: state,
        printQRInTerminal: false,
        logger: pino({ level: 'silent' }),
        browser: ["Mac OS", "Chrome", "121.0.6167.184"],
        connectTimeoutMs: 60000,
        generateHighQualityLinkPreview: true
    });

    sock.ev.on('creds.update', saveCreds);

    // --- [GESTIÓN DE CONEXIÓN] ---
    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            console.clear();
            console.log('✅ QR GENERADO - ESCANEA AHORA:');
            QRCode.generate(qr, { small: true });
        }

        if (connection === 'close') {
            const statusCode = (lastDisconnect?.error as any)?.output?.statusCode;
            console.log(`🔌 Conexión cerrada. Razón: ${statusCode}`);

            if (statusCode === 405) {
                console.log('⚠️ Error 405 detectado. Reintentando en 10s...');
                setTimeout(() => startBot(), 10000); 
            } else if (statusCode !== DisconnectReason.loggedOut) {
                setTimeout(() => startBot(), 5000);
            }
        } else if (connection === 'open') {
            console.log('🎉 ¡CONECTADO EXITOSAMENTE!');
            console.log('📱 Esperando mensajes...');
        }
    });


sock.ev.on('messages.upsert', async (m) => {
    const msg = m.messages[0];
    if (!msg.message || msg.key.fromMe) return;

    try {
        // Al usar 'await', index.ts espera la respuesta de bot.ts
        await handleMessage(sock, msg);
    } catch (error) {
        console.error("❌ Error en el flujo del bot:", error);
    }
});
}

startBot();