import { initializeApp } from "firebase/app";
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  setPersistence,
  browserSessionPersistence
} from "firebase/auth";
import {
  getFirestore,
  collection,
  doc,
  addDoc,
  setDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
  writeBatch
} from "firebase/firestore";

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

// La sesión se borra al cerrar la pestaña.
setPersistence(auth, browserSessionPersistence).catch(console.error);

const provider = new GoogleAuthProvider();

export const loginGoogle = () => signInWithPopup(auth, provider);

// ---------- Notas ----------

// Campos que gestiona Firebase o la app y que no deben sobrescribirse al guardar.
const stripMeta = (note) => {
  const { id, localId, createdAt, updatedAt, ...rest } = note;
  return JSON.parse(JSON.stringify(rest));
};

// Clave de orden: si la nota tiene "order" se usa; si no (notas antiguas),
// se usa la fecha de modificación para conservar el orden que ya tenían.
const sortKey = (n) => {
  if (typeof n.order === 'number') return n.order;
  const ms = n.updatedAt?.toMillis ? n.updatedAt.toMillis() : Date.now();
  return -ms;
};

export const subscribeToNotes = (uid, callback) => {
  const notesRef = collection(db, "users", uid, "notes");
  return onSnapshot(notesRef, (snap) => {
    const notes = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    notes.sort((a, b) => sortKey(a) - sortKey(b));
    callback(notes);
  }, (err) => console.error("Error leyendo notas:", err));
};

export const createFirebaseNote = async (uid, noteData) => {
  const notesRef = collection(db, "users", uid, "notes");
  return await addDoc(notesRef, {
    ...stripMeta(noteData),
    order: -Date.now(), // las notas nuevas aparecen arriba
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });
};

export const updateFirebaseNote = async (uid, noteId, data) => {
  const noteRef = doc(db, "users", uid, "notes", noteId);
  return await setDoc(noteRef, {
    ...stripMeta(data),
    updatedAt: serverTimestamp()
  }, { merge: true });
};

export const deleteFirebaseNote = async (uid, noteId) => {
  const noteRef = doc(db, "users", uid, "notes", noteId);
  return await deleteDoc(noteRef);
};

// Vuelve a crear una nota borrada con su mismo id (para "Deshacer").
export const restoreFirebaseNote = async (uid, note) => {
  const { id, localId, ...data } = note;
  const noteRef = doc(db, "users", uid, "notes", id);
  return await setDoc(noteRef, data);
};

// Guarda el orden de la lista después de arrastrar notas.
export const saveNotesOrder = async (uid, orderedNotes) => {
  const batch = writeBatch(db);
  orderedNotes.forEach((note, index) => {
    batch.update(doc(db, "users", uid, "notes", note.id), { order: index });
  });
  return await batch.commit();
};

// ---------- Dispositivos ----------

const DEVICE_KEY = 'mynotes_device_id';

// Id fijo de este navegador (se guarda en el propio navegador).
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

// Nombre legible, por ejemplo "Android · Chrome".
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

// Anota este dispositivo en la cuenta (o actualiza "último uso").
export const registerDevice = async (uid) => {
  const deviceId = getDeviceId();
  await setDoc(deviceRef(uid, deviceId), {
    name: getDeviceName(),
    lastSeen: serverTimestamp()
  }, { merge: true });
  return deviceId;
};

// Avisa cuando este dispositivo fue cerrado desde otro (su registro desaparece).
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

// Cierra la sesión de otro dispositivo.
export const revokeDevice = async (uid, deviceId) => {
  return await deleteDoc(deviceRef(uid, deviceId));
};

// Cerrar sesión en este dispositivo: lo quita de la lista y sale.
export const logout = async () => {
  const user = auth.currentUser;
  if (user) {
    try { await deleteDoc(deviceRef(user.uid, getDeviceId())); } catch (e) { console.error(e); }
  }
  return signOut(auth);
};

// Salida cuando otro dispositivo nos cerró (el registro ya no existe).
export const forceLogout = () => signOut(auth);
