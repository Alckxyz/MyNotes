import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  setPersistence,
  browserLocalPersistence
} from "firebase/auth";
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  writeBatch
} from "firebase/firestore";
import { encryptData, decryptData, forgetLocalKey } from './vault.js';

const firebaseConfig = {
  apiKey: "AIzaSyBM0D-KfZJxz6v7SCFTIBrN0__jP5LI43E",
  authDomain: "mynotes-b2647.firebaseapp.com",
  projectId: "mynotes-b2647",
  storageBucket: "mynotes-b2647.firebasestorage.app",
  messagingSenderId: "858229444009",
  appId: "1:858229444009:web:cf83203838bbcb1dbc08b8"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// La sesión se recuerda aunque cierres la pestaña (entra directo).
// Si pierdes el dispositivo, ciérralo desde "Mis dispositivos".
setPersistence(auth, browserLocalPersistence).catch(console.error);

const provider = new GoogleAuthProvider();

export const loginGoogle = () => signInWithPopup(auth, provider);

// ---------- Contraseña (llave maestra cifrada) ----------

const vaultRef = (uid) => doc(db, "users", uid, "security", "vault");

// Devuelve los datos de la contraseña o null si todavía no se ha creado.
export const getVault = async (uid) => {
  const snap = await getDoc(vaultRef(uid));
  return snap.exists() ? snap.data() : null;
};

export const saveVault = async (uid, vaultData) => {
  return await setDoc(vaultRef(uid), { ...vaultData, updatedAt: serverTimestamp() });
};

// ---------- Notas (siempre cifradas en Firebase) ----------

let notesKey = null; // llave de cifrado activa en esta sesión
export const setNotesKey = (cryptoKey) => { notesKey = cryptoKey; };

// Campos que NO se cifran (los necesita Firebase para ordenar).
const META_KEYS = ['id', '_raw', '_broken', 'order', 'createdAt', 'updatedAt', 'enc', 'iv', 'v', 'localId', 'tempKey'];

const contentOf = (note) => {
  const out = {};
  Object.keys(note).forEach(k => { if (!META_KEYS.includes(k)) out[k] = note[k]; });
  return JSON.parse(JSON.stringify(out));
};

const sortKey = (n) => {
  if (typeof n.order === 'number') return n.order;
  const ms = n.updatedAt?.toMillis ? n.updatedAt.toMillis() : Date.now();
  return -ms;
};

const notesCol = (uid) => collection(db, "users", uid, "notes");
const noteRef = (uid, id) => doc(db, "users", uid, "notes", id);

// Guarda la nota cifrada, reemplazando el documento entero
// (así no queda ningún texto sin cifrar de versiones anteriores).
const writeEncrypted = async (uid, id, note) => {
  const { enc, iv } = await encryptData(notesKey, contentOf(note));
  return await setDoc(noteRef(uid, id), {
    enc, iv, v: 1,
    order: typeof note.order === 'number' ? note.order : sortKey(note),
    createdAt: note.createdAt || serverTimestamp(),
    updatedAt: serverTimestamp()
  });
};

const migrated = new Set();

export const subscribeToNotes = (uid, callback) => {
  let lastRun = 0;
  return onSnapshot(notesCol(uid), async (snap) => {
    const run = ++lastRun;
    const notes = await Promise.all(snap.docs.map(async (d) => {
      const raw = d.data();
      const meta = { id: d.id, _raw: raw, order: raw.order, createdAt: raw.createdAt, updatedAt: raw.updatedAt };
      if (raw.enc) {
        try {
          return { ...(await decryptData(notesKey, raw)), ...meta };
        } catch (e) {
          console.error("No se pudo descifrar la nota", d.id, e);
          return { ...meta, type: 'text', title: '🔒 Nota ilegible', subtitle: 'Cifrada con otra contraseña', content: '', _broken: true };
        }
      }
      // Nota antigua sin cifrar: se muestra y se cifra automáticamente.
      const note = { ...raw, ...meta };
      if (!migrated.has(d.id)) {
        migrated.add(d.id);
        writeEncrypted(uid, d.id, note).catch(e => console.error("Error cifrando nota antigua:", e));
      }
      return note;
    }));
    if (run !== lastRun) return; // llegó una versión más nueva mientras tanto
    notes.sort((a, b) => sortKey(a) - sortKey(b));
    callback(notes);
  }, (err) => console.error("Error leyendo notas:", err));
};

export const createFirebaseNote = async (uid, noteData) => {
  const { enc, iv } = await encryptData(notesKey, contentOf(noteData));
  return await addDoc(notesCol(uid), {
    enc, iv, v: 1,
    order: -Date.now(), // las notas nuevas aparecen arriba
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
};

export const updateFirebaseNote = async (uid, noteId, note) => writeEncrypted(uid, noteId, note);

export const deleteFirebaseNote = async (uid, noteId) => deleteDoc(noteRef(uid, noteId));

// Vuelve a crear una nota borrada tal como estaba (para "Deshacer").
export const restoreFirebaseNote = async (uid, note) => {
  migrated.delete(note.id); // si era una nota antigua, que se vuelva a cifrar
  return await setDoc(noteRef(uid, note.id), note._raw);
};

export const saveNotesOrder = async (uid, orderedNotes) => {
  const batch = writeBatch(db);
  orderedNotes.forEach((note, index) => batch.update(noteRef(uid, note.id), { order: index }));
  return await batch.commit();
};

// ---------- Dispositivos ----------

const DEVICE_KEY = 'mynotes_device_id';

export const getDeviceId = () => {
  let id = null;
  try { id = localStorage.getItem(DEVICE_KEY); } catch (e) {}
  if (!id) {
    id = crypto.randomUUID
      ? crypto.randomUUID()
      : String(Date.now()) + Math.random().toString(16).slice(2);
    try { localStorage.setItem(DEVICE_KEY, id); } catch (e) {}
  }
  return id;
};

export const getDeviceName = () => {
  const ua = navigator.userAgent;
  let os = 'Otro';
  if (/Android/i.test(ua)) os = 'Android';
  else if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/CrOS/i.test(ua)) os = 'Chromebook';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'Mac';
  else if (/Linux/i.test(ua)) os = 'Linux';

  let browser = 'Navegador';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/OPR\/|Opera/i.test(ua)) browser = 'Opera';
  else if (/SamsungBrowser/i.test(ua)) browser = 'Samsung Internet';
  else if (/Firefox|FxiOS/i.test(ua)) browser = 'Firefox';
  else if (/Chrome|CriOS/i.test(ua)) browser = 'Chrome';
  else if (/Safari/i.test(ua)) browser = 'Safari';

  return `${os} · ${browser}`;
};

const deviceRef = (uid, deviceId) => doc(db, "users", uid, "devices", deviceId);

// ¿Este navegador sigue en la lista de dispositivos de confianza?
export const isDeviceTrusted = async (uid) => {
  const snap = await getDoc(deviceRef(uid, getDeviceId()));
  return snap.exists();
};

export const registerDevice = async (uid) => {
  const deviceId = getDeviceId();
  await setDoc(deviceRef(uid, deviceId), {
    name: getDeviceName(),
    lastSeen: serverTimestamp()
  }, { merge: true });
  return deviceId;
};

export const watchThisDevice = (uid, deviceId, onRevoked) => {
  return onSnapshot(deviceRef(uid, deviceId), (snap) => {
    if (!snap.exists()) onRevoked();
  }, (err) => console.error("Error vigilando dispositivo:", err));
};

export const subscribeToDevices = (uid, callback) => {
  return onSnapshot(collection(db, "users", uid, "devices"), (snap) => {
    const devices = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    devices.sort((a, b) => (b.lastSeen?.toMillis?.() || 0) - (a.lastSeen?.toMillis?.() || 0));
    callback(devices);
  }, (err) => console.error("Error leyendo dispositivos:", err));
};

export const revokeDevice = async (uid, deviceId) => deleteDoc(deviceRef(uid, deviceId));

// Cerrar sesión aquí: quita este dispositivo de la lista y olvida la llave.
// La próxima vez se pedirá la contraseña.
export const logout = async () => {
  const user = auth.currentUser;
  if (user) {
    forgetLocalKey(user.uid);
    try { await deleteDoc(deviceRef(user.uid, getDeviceId())); } catch (e) { console.error(e); }
  }
  setNotesKey(null);
  return signOut(auth);
};

// Salida cuando otro dispositivo nos cerró.
export const forceLogout = () => {
  const user = auth.currentUser;
  if (user) forgetLocalKey(user.uid);
  setNotesKey(null);
  return signOut(auth);
};

// "Olvidé mi contraseña": borra TODAS las notas, la contraseña y los dispositivos.
export const wipeAccount = async (uid) => {
  const [notesSnap, devicesSnap] = await Promise.all([
    getDocs(notesCol(uid)),
    getDocs(collection(db, "users", uid, "devices"))
  ]);
  const refs = [...notesSnap.docs.map(d => d.ref), ...devicesSnap.docs.map(d => d.ref), vaultRef(uid)];
  for (let i = 0; i < refs.length; i += 400) {
    const batch = writeBatch(db);
    refs.slice(i, i + 400).forEach(r => batch.delete(r));
    await batch.commit();
  }
  forgetLocalKey(uid);
};
