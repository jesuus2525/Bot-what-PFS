// src/constants.ts

export function extraerNombreLimpio(texto: string): string | null {
    // 1. Normalización inicial
    let limpio = texto.toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, ""); // Quita acentos

    // 2. Lista de "Ruido" (Frases que la gente usa para presentarse)
    const ruido = [
        'buenas tardes', 'buenos dias', 'buenas noches', 'hola', 'soy',  'buen dia', 'buenas', 'me llamo', 'mi nombre es', 'mucho gusto', 'hey', 'saludos'
        ,'me llamo', 'mi nombre es', 'mucho gusto', 'hey', 'saludos'
    ];

    // 3. Eliminamos el ruido del texto
    ruido.forEach(frase => {
        limpio = limpio.replace(frase, "");
    });

    // 4. Limpieza final de símbolos y espacios sobrantes
    limpio = limpio.replace(/[^a-z\s]/g, "").trim();

    // 5. Validación de calidad: 
    // Si después de limpiar queda algo razonable (entre 2 y 20 letras)
    if (limpio.length >= 2 && limpio.length <= 25) {
        // Formateamos: "juan perez" -> "Juan Perez"
        return limpio.split(' ')
            .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
            .join(' ');
    }

    return null; // No se pudo encontrar un nombre válido
}


// src/constants.ts

export const DESPEDIDAS = [
    'adios', 'chao', 'hasta luego', 'nos vemos', 'bye', 
    'hasta pronto', 'me voy', 'gracias adios', 'feliz dia', 'buenas noches'
];

export function esDespedida(texto: string): boolean {
    const limpio = texto.toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z\s]/g, "")
        .trim();
        
    // Verifica si alguna frase de despedida está contenida en el texto
    return DESPEDIDAS.some(despedida => limpio.includes(despedida));
}