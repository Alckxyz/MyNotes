// Cifrado de notas (AES-GCM de 256 bits, con la Web Crypto del navegador).
//
// Cómo funciona:
// - Hay una "llave maestra" aleatoria que cifra y descifra todas las notas.
// - En Firebase la llave maestra se guarda cifrada con tu contraseña.
// - En cada dispositivo de confianza la llave maestra se guarda en el navegador,
//   así no hace falta escribir la contraseña cada vez.
// - Cambiar la contraseña solo vuelve a cifrar la llave maestra: las notas no cambian.

const ITERATIONS = 250000;

const toB64 = (buffer) => {
    const bytes = new Uint8Array(buffer);
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
};

const fromB64 = (b64) => {
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
};

const deriveKey = async (password, salt, iterations) => {
    const base = await crypto.subtle.importKey(
        'raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']
    );
    return crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        base,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
    );
};

// Crea una llave maestra nueva (texto base64).
export const generateMasterKey = () => toB64(crypto.getRandomValues(new Uint8Array(32)));

// Cifra la llave maestra con la contraseña -> datos para guardar en Firebase.
export const lockMasterKey = async (masterKeyB64, password) => {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt, ITERATIONS);
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, fromB64(masterKeyB64));
    return {
        encryptedMasterKey: toB64(encrypted),
        salt: toB64(salt),
        iv: toB64(iv),
        iterations: ITERATIONS
    };
};

// Abre la llave maestra con la contraseña. Lanza error si la contraseña es incorrecta.
export const unlockMasterKey = async (vault, password) => {
    try {
        const key = await deriveKey(password, fromB64(vault.salt), vault.iterations || ITERATIONS);
        const decrypted = await crypto.subtle.decrypt(
            { name: 'AES-GCM', iv: fromB64(vault.iv) }, key, fromB64(vault.encryptedMasterKey)
        );
        return toB64(decrypted);
    } catch (e) {
        throw new Error('Contraseña incorrecta');
    }
};

// Convierte la llave maestra (base64) en una llave usable para cifrar notas.
export const importMasterKey = (masterKeyB64) =>
    crypto.subtle.importKey('raw', fromB64(masterKeyB64), { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);

// Cifra un objeto (la nota) -> { enc, iv }
export const encryptData = async (cryptoKey, obj) => {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = new TextEncoder().encode(JSON.stringify(obj));
    const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, data);
    return { enc: toB64(encrypted), iv: toB64(iv) };
};

// Descifra { enc, iv } -> objeto original
export const decryptData = async (cryptoKey, { enc, iv }) => {
    const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, cryptoKey, fromB64(enc));
    return JSON.parse(new TextDecoder().decode(decrypted));
};

// ---- Llave guardada en este navegador ----

const localKeyName = (uid) => `mynotes_key_${uid}`;

export const getLocalKey = (uid) => {
    try { return localStorage.getItem(localKeyName(uid)); } catch (e) { return null; }
};

export const saveLocalKey = (uid, masterKeyB64) => {
    try { localStorage.setItem(localKeyName(uid), masterKeyB64); } catch (e) { console.error(e); }
};

export const forgetLocalKey = (uid) => {
    try { localStorage.removeItem(localKeyName(uid)); } catch (e) {}
};
