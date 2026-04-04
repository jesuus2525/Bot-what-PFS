import { db } from './database.js';
import { extraerNombreLimpio, esDespedida } from './constants.js';

// ============================================================================
// BLOQUE 1: REGLAS DE LA MÁQUINA DE ESTADOS (El "Cerebro")
// Aquí definimos estrictamente desde qué estado se puede ir a qué otro.
// ============================================================================
const transicionesPermitidas: Record<string, Record<string, string>> = {
    'SALUDO': {
        'REACTIVAR': 'MENU_PRINCIPAL'
    },
    'ESPERANDO_NOMBRE': {
        'NOMBRE_VALIDO': 'MENU_PRINCIPAL',
        'NOMBRE_INVALIDO': 'ESPERANDO_NOMBRE' // Se queda en el mismo ciclo
    },
    'MENU_PRINCIPAL': {
        'ELEGIR_PRODUCTOS': 'PRODUCTOS',
        'ELEGIR_SERVICIOS': 'SERVICIOS',
        'ELEGIR_RECLAMOS': 'RECLAMOS',
        'ELEGIR_HORARIO': 'HORARIO',
        'ELEGIR_ASESOR': 'ASESOR',
        'DESPEDIDA': 'SALUDO',
        'OPCION_INVALIDA': 'MENU_PRINCIPAL'
    },
    'PRODUCTOS': {
        'VOLVER': 'MENU_PRINCIPAL',
        // Aquí podrías agregar sub-estados como 'COMPRANDO_ELECTRONICA' en el futuro
    },
    'SERVICIOS': {
        'VOLVER': 'MENU_PRINCIPAL'
    },
    'RECLAMOS': {
        'RECLAMO_ENVIADO': 'MENU_PRINCIPAL'
    },
    'ASESOR': {
         // Un asesor debe liberarlo manualmente, no hay transiciones por texto
    }
};

export async function handleMessage(socket: any, msg: any) {
    const from = msg.key.remoteJid;
    const text = (msg.message?.conversation || msg.message?.extendedTextMessage?.text || "").trim();
    const pushName = msg.pushName || "amigo(a)";

    try {
        // ============================================================================
        // BLOQUE 2: PREPARACIÓN Y EXTRACCIÓN DE DATOS (Firebase)
        // ============================================================================
        const userRef = db.collection('clientes').doc(from);
        const userconver = db.collection('conversaciones').doc(from);
        const historialRef = userconver.collection('historial');
        
        const userDoc = await userRef.get();
        const ahora = new Date();
        const userData = userDoc.data();

        const enviarYGuardar = async (texto: string) => {
            await socket.sendMessage(from, { text: texto });
            await historialRef.add({
                mensaje: texto,
                tipos: 'saliente',
                estadoAlEnviar: userData?.estado || 'NUEVO',
                fecha: ahora.toISOString()
            });
        };

        await historialRef.add({ mensaje: text,
                                tipos: 'entrante',
                                estadoAlEnviar: userData?.estado || 'NUEVO',
                                fecha: ahora.toISOString() });


        await userconver.set({ 
                                ultimaInteraccion: ahora.toISOString(),
                                ultimoMensajess: text,
                                telefono: from 
        }, { merge: true });
// 4. LÓGICA DE SALUDO / REACTIVACIÓN
        const ultimaVez = new Date(userData?.ultimaInteraccion || ahora); 
        const diferenciaHoras = (ahora.getTime() - ultimaVez.getTime()) / (1000 * 60 * 60);
    if (!userDoc.exists) {
            await userRef.set({ telefono: from, 
                                estado: 'INICIO_CLIENTE_NUEVO', 
                                ultimaInteraccion: ahora.toISOString(),
                                fecha_Registro: ahora.toISOString() 
            });
            console.log("🆕 Usuario nuevo registrado.");
            await enviarYGuardar(`¡Hola! Bienvenido. ¿Cómo te llamas?`);
            await userRef.set({ 
                                estado: 'ESPERANDO_NOMBRE', 
                                ultimaInteraccion: ahora.toISOString(),
                                fecha_Registro: ahora.toISOString()
            });
            return;
             } // if 
             else if (diferenciaHoras > 6 && userDoc.exists) {
            // --- CASO 2: USUARIO ANTIGUO (> 6 horas) ---
            console.log(`⏳ Usuario antiguo (${userData?.nombre}). Reactivando...`);
            await enviarYGuardar(`¡Hola de nuevo, *${userData?.nombre || pushName}*! 👋 Qué bueno verte otra vez. ¿En qué puedo ayudarte hoy?\n\n1️⃣ *Productos*\n2️⃣ *Servicios*\n3️⃣ *Soporte y Reclamos*\n4️⃣ *Horarios*\n5️⃣ *Hablar con un asesor*`);
            await userRef.update({ 
                                    estado: 'MENU_PRINCIPAL', 
                                    ultimaInteraccion: ahora.toISOString() 
            });
                }
                else if (diferenciaHoras < 6 && userDoc.exists && diferenciaHoras > 2 && userDoc.exists) {
            // --- CASO 2: USUARIO ANTIGUO (> 6 horas) ---
            console.log(`⏳ Usuario  reciente (${userData?.nombre}). Reactivando...`);
            await enviarYGuardar(`¡Seguimos en línea, *${userData?.nombre || pushName}*! 👋 Dime, ¿en qué más te puedo apoyar de estas opciones? \n\n1️⃣ *Productos*\n2️⃣ *Servicios*\n3️⃣ *Soporte y Reclamos*\n4️⃣ *Horarios*\n5️⃣ *Hablar con un asesor*`);
            await userRef.update({ 
                                    estado: 'MENU_PRINCIPAL', 
                                    ultimaInteraccion: ahora.toISOString() 
            });
                }  

        // ============================================================================
        // BLOQUE 3: TRADUCTOR DE INTENCIONES (Generador de Eventos)
        // Convertimos el texto del usuario en un "Evento" que la máquina entienda.
        // ============================================================================
        const normalizar = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
        const input = normalizar(text);
        const coincide = (keywords: string[]) => keywords.some(k => input.includes(normalizar(k)));

        const estadoActual = userData?.estado || 'SALUDO';
        let eventoDisparado = '';

        // Solo evaluamos las intenciones dependiendo de dónde está el usuario
        if (estadoActual === 'ESPERANDO_NOMBRE') {
            eventoDisparado = extraerNombreLimpio(text) ? 'NOMBRE_VALIDO' : 'NOMBRE_INVALIDO';
        } 
        else if (estadoActual === 'MENU_PRINCIPAL') {
            if (coincide(['1', 'producto', 'catalogo'])) eventoDisparado = 'ELEGIR_PRODUCTOS';
            else if (coincide(['2', 'servicio'])) eventoDisparado = 'ELEGIR_SERVICIOS';
            else if (coincide(['3', 'reclamo'])) eventoDisparado = 'ELEGIR_RECLAMOS';
            else if (coincide(['4', 'horario'])) eventoDisparado = 'ELEGIR_HORARIO';
            else if (coincide(['5', 'asesor'])) eventoDisparado = 'ELEGIR_ASESOR';
            else if (esDespedida(text)) eventoDisparado = 'DESPEDIDA';
            else eventoDisparado = 'OPCION_INVALIDA';
        }
        else if (['PRODUCTOS', 'SERVICIOS'].includes(estadoActual)) {
            if (coincide(['0', 'volver', 'menu'])) eventoDisparado = 'VOLVER';
        }
        else if (estadoActual === 'RECLAMOS') {
            eventoDisparado = 'RECLAMO_ENVIADO'; // Cualquier texto se asume como el reclamo
        }

      

        // Si la transición existe en nuestras reglas, actuamos
        // ============================================================================
        // BLOQUE 4: MOTOR DE TRANSICIÓN Y EJECUCIÓN (Con tus mensajes originales)
        // ============================================================================
        
        // Buscamos cuál es el estado destino basado en las reglas del BLOQUE 1
        const estadoDestino = transicionesPermitidas[estadoActual]?.[eventoDisparado];

        // Si la transición existe en nuestras reglas, actuamos
        if (estadoDestino) {
            
            // --- TUS MENSAJES EXACTOS SEGÚN EL EVENTO ---
            // Si la transición existe en nuestras reglas, actuamos
            
            // 👇 ESTOS DOS EVENTOS SON LOS QUE FALTABAN 👇
            if (eventoDisparado === 'NOMBRE_VALIDO') {
                const nombreExtraido = extraerNombreLimpio(text);
                
                // IMPORTANTE: Guardamos el nombre en Firebase para recordarlo
                await userRef.update({ nombre: nombreExtraido }); 
                
                await enviarYGuardar(`¡Entendido! Un placer, *${nombreExtraido}* 🚀\n\n¿En qué puedo ayudarte hoy? Selecciona una opción o descríbela:\n\n1️⃣ *Productos*\n2️⃣ *Servicios*\n3️⃣ *Soporte y Reclamos*\n4️⃣ *Horarios*\n5️⃣ *Hablar con un asesor*`);
            }
            else if (eventoDisparado === 'NOMBRE_INVALIDO') {
                await enviarYGuardar("No alcancé a captar tu nombre. 😅 ¿Podrías decirme solo cómo te llamas?");
            }
           
            
            if (eventoDisparado === 'ELEGIR_PRODUCTOS') {
                await enviarYGuardar("📦 *NUESTROS PRODUCTOS*\n¿Qué categoría buscas?\n\n1. Electrónica 💻\n2. Hogar 🏠\n3. Ofertas 🏷️\n\n_Escribe '0' o 'volver' para ir al menú principal._");
            } 
            else if (eventoDisparado === 'ELEGIR_SERVICIOS') {
                await enviarYGuardar("🛠️ *NUESTROS SERVICIOS*\n\n1. Desarrollo Web\n2. Soporte Técnico\n\n_Escribe '0' o 'volver' para regresar._");
            }
            else if (eventoDisparado === 'ELEGIR_RECLAMOS') {
                await enviarYGuardar("⚠️ *SOPORTE Y RECLAMOS*\n\nLamentamos el inconveniente. Por favor, descríbenos qué sucedió y un asesor lo revisará en breve.");
            }
            else if (eventoDisparado === 'ELEGIR_HORARIO') {
                await enviarYGuardar("🕒 *HORARIOS:* Lun-Vie (8am - 6pm)\n📍 *UBICACIÓN:* Calle Falsa 123.\n\n_¿Necesitas algo más del menú?_");
            }
            else if (eventoDisparado === 'ELEGIR_ASESOR') {
                await enviarYGuardar("⏳ Conectando con un asesor humano... El bot se silenciará hasta que te atiendan.");
            }
            else if (eventoDisparado === 'VOLVER') {
                await enviarYGuardar(`Volviendo al menú principal, ${userData?.nombre}... ¿Qué más necesitas?`);
                await enviarYGuardar(`¡Entendido! Un placer, *${userData?.nombre}* 🚀\n\n¿En qué puedo ayudarte hoy? Selecciona una opción o descríbela:\n\n1️⃣ *Productos*\n2️⃣ *Servicios*\n3️⃣ *Soporte y Reclamos*\n4️⃣ *Horarios*\n5️⃣ *Hablar con un asesor*`);
            }
            else if (eventoDisparado === 'RECLAMO_ENVIADO') {
                // Como es un reclamo, guardamos el texto adicionalmente en Firebase
                await userRef.update({ ultimoReclamo: text });
                await enviarYGuardar("✅ Hemos guardado tu reporte. Nuestro equipo de calidad lo revisará y te contactaremos. Te devuelvo al menú principal.");
            }
            else if (eventoDisparado === 'DESPEDIDA') {
                await enviarYGuardar(`¡Gracias por comunicarte con nosotros, ${userData?.nombre}! Que tengas un excelente día. 👋`);
            }

            // Finalmente, guardamos el nuevo estado seguro en la base de datos
            await userRef.update({ 
                estado: estadoDestino, 
                ultimaInteraccion: ahora.toISOString() 
            });
            console.log(`✅ Transición exitosa: [${estadoActual}] -> (${eventoDisparado}) -> [${estadoDestino}]`);
            
        } 
        else {
            // --- MANEJO DE ERRORES (Cuando envían algo que no coincide) ---
            console.log(`❌ Transición bloqueada desde [${estadoActual}]`);
            
            let intentos = (userData?.intentosMenu || 0) + 1;
            await userRef.update({ intentosMenu: intentos });

            if (intentos >= 3) {
                // Lo enviamos con un asesor a la fuerza si falla mucho
                await userRef.update({ 
                    estado: 'ASESOR', 
                    intentosMenu: 0, 
                    ultimaInteraccion: ahora.toISOString() 
                });
                await enviarYGuardar("Parece que no logro entenderte. Te pasaré con un asesor humano para ayudarte mejor. 😊");
            } else {
                await enviarYGuardar("❌ No logré entender esa opción. Puedes usar el número (ej: '1') o una palabra clave (ej: 'productos').");
            }
        }
    } catch (error) {
        console.error("❌ Error interno en bot.ts:", error);
    }
}