import React, { useState, useRef, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import * as htmlToImage from 'html-to-image';
import htm from 'htm';
import * as Lucide from 'lucide-react';

import { ListView } from './components/ListView.js';
import { TypePicker } from './components/TypePicker.js';
import { NoteEditor } from './components/NoteEditor.js';
import { DevicesModal } from './components/DevicesModal.js';
import { UnlockScreen } from './components/UnlockScreen.js';
import { SetPasswordModal } from './components/SetPasswordModal.js';
import {
    auth,
    loginGoogle,
    logout,
    forceLogout,
    getVault,
    saveVault,
    setNotesKey,
    subscribeToNotes,
    createFirebaseNote,
    updateFirebaseNote,
    deleteFirebaseNote,
    restoreFirebaseNote,
    saveNotesOrder,
    isDeviceTrusted,
    registerDevice,
    watchThisDevice,
    wipeAccount
} from './firebase.js';
import {
    generateMasterKey,
    lockMasterKey,
    unlockMasterKey,
    importMasterKey,
    getLocalKey,
    saveLocalKey,
    forgetLocalKey
} from './vault.js';

const html = htm.bind(React.createElement);

// true si el usuario está escribiendo en un campo (para no robarle Ctrl+Z).
const isTyping = () => {
    const el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

const FullScreenMessage = ({ icon, text, children }) => html`
    <div style=${{ height: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-color)', padding: '20px' }}>
        <div style=${{ textAlign: 'center' }}>
            ${icon}
            <p style=${{ marginTop: '16px' }}>${text}</p>
            ${children}
        </div>
    </div>
`;

const App = () => {
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    // checking | setup | locked | open | error
    const [lockState, setLockState] = useState('checking');
    const [vault, setVault] = useState(null);
    const [masterKey, setMasterKey] = useState(null); // necesaria para cambiar la contraseña
    const [notes, setNotes] = useState([]);
    const [deletedStack, setDeletedStack] = useState([]);
    const [view, setView] = useState('list'); // list, create-picker, edit
    const [editingNote, setEditingNote] = useState(null);
    const [deviceId, setDeviceId] = useState(null);
    const [showDevices, setShowDevices] = useState(false);
    const [showChangePassword, setShowChangePassword] = useState(false);
    const [checkRun, setCheckRun] = useState(0);
    const exportRef = useRef(null);
    const unwatchRef = useRef(null);

    // ---- Botón "Atrás" (celular y navegador) ----
    // Al abrir una nota se añade un paso al historial del navegador.
    // Así "Atrás" cierra la nota y vuelve a la lista, en vez de salir de la app.
    const viewRef = useRef(view);
    viewRef.current = view;
    const closingByUi = useRef(false);   // se cerró con la X / Back de la app
    const leaveGuardRef = useRef(null);  // la nota abierta dice si se puede salir

    useEffect(() => {
        // Si se recargó la página con un paso viejo, se limpia
        if (window.history.state?.notesView) window.history.replaceState(null, '');
    }, []);

    useEffect(() => {
        if (view !== 'list' && !window.history.state?.notesView) {
            window.history.pushState({ notesView: view }, '');
        }
    }, [view]);

    useEffect(() => {
        const onPop = () => {
            if (viewRef.current === 'list') return; // en la lista, "Atrás" funciona normal
            if (!closingByUi.current && viewRef.current === 'edit' && leaveGuardRef.current && !leaveGuardRef.current()) {
                // Tenía cambios sin guardar y eligió quedarse
                window.history.pushState({ notesView: 'edit' }, '');
                return;
            }
            closingByUi.current = false;
            setView('list');
            setEditingNote(null);
        };
        window.addEventListener('popstate', onPop);
        return () => window.removeEventListener('popstate', onPop);
    }, []);

    // Volver a la lista desde un botón de la app (X o Back)
    const backToList = () => {
        if (window.history.state?.notesView) {
            closingByUi.current = true;
            window.history.back(); // quita el paso del historial; onPop cierra la vista
        } else {
            setView('list');
            setEditingNote(null);
        }
    };

    const stopWatching = () => {
        if (unwatchRef.current) { unwatchRef.current(); unwatchRef.current = null; }
    };

    // Sesión de Google
    useEffect(() => {
        return auth.onAuthStateChanged((u) => {
            setUser(u);
            setAuthLoading(false);
            if (!u) {
                stopWatching();
                setNotesKey(null);
                setMasterKey(null);
                setVault(null);
                setNotes([]);
                setDeletedStack([]);
                setEditingNote(null);
                setView('list');
                setShowDevices(false);
                setShowChangePassword(false);
                setDeviceId(null);
                setLockState('checking');
            }
        });
    }, []);

    // Abre las notas con la llave maestra y marca este navegador como de confianza.
    const openWithKey = async (uid, masterKeyB64) => {
        const cryptoKey = await importMasterKey(masterKeyB64);
        setNotesKey(cryptoKey);
        setMasterKey(masterKeyB64);
        saveLocalKey(uid, masterKeyB64);
        try {
            const id = await registerDevice(uid);
            setDeviceId(id);
            stopWatching();
            unwatchRef.current = watchThisDevice(uid, id, () => {
                setNotes([]);
                forceLogout();
                alert("Se cerró la sesión en este dispositivo desde otro dispositivo.");
            });
        } catch (e) {
            console.error("No se pudo registrar el dispositivo:", e);
        }
        setLockState('open');
    };

    // Al iniciar sesión: ¿este navegador ya es de confianza?
    useEffect(() => {
        if (!user) return;
        let cancelled = false;
        (async () => {
            setLockState('checking');
            try {
                const v = await getVault(user.uid);
                if (cancelled) return;
                setVault(v);
                if (!v) { setLockState('setup'); return; }

                const localKey = getLocalKey(user.uid);
                const trusted = localKey ? await isDeviceTrusted(user.uid) : false;
                if (cancelled) return;
                if (localKey && trusted) {
                    await openWithKey(user.uid, localKey);
                } else {
                    forgetLocalKey(user.uid); // lo cerraron desde otro dispositivo
                    setLockState('locked');
                }
            } catch (e) {
                console.error("Error comprobando la seguridad:", e);
                if (!cancelled) setLockState('error');
            }
        })();
        return () => { cancelled = true; stopWatching(); };
    }, [user, checkRun]);

    // Notas (solo con la app abierta)
    useEffect(() => {
        if (!user || lockState !== 'open') return;
        return subscribeToNotes(user.uid, setNotes);
    }, [user, lockState]);

    // ---- Contraseña ----

    const handleSetup = async (password) => {
        const existing = await getVault(user.uid);
        if (existing) { // ya había una contraseña creada desde otro dispositivo
            setVault(existing);
            setLockState('locked');
            return;
        }
        const mk = generateMasterKey();
        const v = await lockMasterKey(mk, password);
        await saveVault(user.uid, v);
        setVault(v);
        await openWithKey(user.uid, mk);
    };

    const handleUnlock = async (password) => {
        const mk = await unlockMasterKey(vault, password); // lanza error si es incorrecta
        await openWithKey(user.uid, mk);
    };

    const handleForgot = async () => {
        await wipeAccount(user.uid);
        setVault(null);
        setNotes([]);
        setLockState('setup');
    };

    const handleChangePassword = async (password) => {
        const v = await lockMasterKey(masterKey, password);
        await saveVault(user.uid, v);
        setVault(v);
        setShowChangePassword(false);
        alert("Contraseña cambiada.");
    };

    // ---- Notas ----

    const deleteNote = async (id) => {
        if (!user) return;
        const note = notes.find(n => n.id === id);
        if (!note) return;
        setDeletedStack(prev => [note, ...prev].slice(0, 20));
        try {
            await deleteFirebaseNote(user.uid, id);
        } catch (e) {
            console.error("Error al borrar:", e);
            alert("No se pudo borrar la nota.");
        }
    };

    const undo = async () => {
        if (!user || deletedStack.length === 0) return;
        const [note, ...rest] = deletedStack;
        setDeletedStack(rest);
        try {
            await restoreFirebaseNote(user.uid, note);
        } catch (e) {
            console.error("Error al restaurar:", e);
            alert("No se pudo recuperar la nota.");
        }
    };

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (view === 'list' && lockState === 'open' && (e.ctrlKey || e.metaKey) && e.key === 'z' && !isTyping()) {
                e.preventDefault();
                undo();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [view, deletedStack, user, lockState]);

    const startCreate = () => {
        if (!user) return alert("Inicia sesión para crear notas.");
        setView('create-picker');
    };

    const createNote = (type) => {
        setEditingNote({
            id: null,
            tempKey: Date.now(),
            type,
            title: '',
            subtitle: '',
            content: type === 'text' ? '' : [],
        });
        setView('edit');
    };

    // Guarda sin salir de la nota. Devuelve el id de la nota en Firebase.
    const saveNote = async (updatedNote) => {
        if (!user) throw new Error("Sin sesión");
        if (updatedNote.id) {
            await updateFirebaseNote(user.uid, updatedNote.id, updatedNote);
            return updatedNote.id;
        }
        const ref = await createFirebaseNote(user.uid, updatedNote);
        return ref.id;
    };

    // Poner o quitar la portada (URL de imagen) de una nota
    const setNoteCover = async (note, coverUrl) => {
        if (!user) return;
        const updated = { ...note };
        if (coverUrl) updated.coverUrl = coverUrl; else delete updated.coverUrl;
        await updateFirebaseNote(user.uid, note.id, updated);
    };

    const reorderNotes = async (newNotes) => {
        if (!user) return;
        setNotes(newNotes);
        try {
            await saveNotesOrder(user.uid, newNotes);
        } catch (e) {
            console.error("Error al guardar el orden:", e);
        }
    };

    const editNote = (note) => {
        if (note._broken) return alert("Esta nota no se puede abrir: está cifrada con una llave distinta.");
        setEditingNote(note);
        setView('edit');
    };

    const exportAsImage = async (note) => {
        if (!exportRef.current) return;
        try {
            const dataUrl = await htmlToImage.toPng(exportRef.current, {
                backgroundColor: '#ffffff',
                style: { position: 'static', left: '0', top: '0', display: 'block' }
            });
            const link = document.createElement('a');
            link.download = `${note.title || 'nota'}.png`;
            link.href = dataUrl;
            link.click();
        } catch (err) {
            console.error('Error exportando imagen', err);
        }
    };

    const handleLogin = async () => {
        try {
            await loginGoogle();
        } catch (e) {
            console.error(e);
            if (e.code === 'auth/unauthorized-domain') {
                alert("Error: este dominio no está autorizado en Firebase Authentication.");
            } else if (e.code !== 'auth/popup-closed-by-user') {
                alert("Error al iniciar sesión: " + e.message);
            }
        }
    };

    // ---- Pantallas ----

    const spinner = html`<${Lucide.Loader2} className="spin" size=${48} style=${{ color: 'var(--accent)' }} />`;

    if (authLoading) {
        return html`<${FullScreenMessage} icon=${spinner} text="Cargando sesión..." />`;
    }

    if (user && lockState === 'checking') {
        return html`<${FullScreenMessage} icon=${spinner} text="Abriendo tus notas..." />`;
    }

    if (user && lockState === 'error') {
        return html`
            <${FullScreenMessage}
                icon=${html`<${Lucide.WifiOff} size=${48} style=${{ color: 'var(--danger)' }} />`}
                text="No se pudo conectar. Revisa tu internet."
            >
                <button onClick=${() => setCheckRun(n => n + 1)} style=${{ margin: '16px auto 0', background: 'var(--accent)', padding: '12px 24px', borderRadius: '10px', fontWeight: 'bold' }}>
                    Reintentar
                </button>
                <button onClick=${logout} style=${{ margin: '12px auto 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
                    Cerrar sesión
                </button>
            </${FullScreenMessage}>
        `;
    }

    if (user && lockState === 'setup') {
        return html`<${SetPasswordModal} mode="setup" onConfirm=${handleSetup} onCancel=${logout} />`;
    }

    if (user && lockState === 'locked') {
        return html`<${UnlockScreen} onUnlock=${handleUnlock} onForgot=${handleForgot} onLogout=${logout} />`;
    }

    return html`
        <div style=${{ height: '100dvh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            ${view === 'list' && html`
                <${ListView}
                    notes=${user ? notes : []}
                    user=${user}
                    onLogin=${handleLogin}
                    onLogout=${logout}
                    onOpenDevices=${() => setShowDevices(true)}
                    onChangePassword=${() => setShowChangePassword(true)}
                    onAdd=${startCreate}
                    onEdit=${editNote}
                    onDelete=${deleteNote}
                    onSetCover=${setNoteCover}
                    onReorder=${reorderNotes}
                    onUndo=${undo}
                    hasHistory=${deletedStack.length > 0}
                />
            `}

            ${view === 'create-picker' && html`
                <${TypePicker}
                    onSelect=${createNote}
                    onCancel=${backToList}
                />
            `}

            ${view === 'edit' && editingNote && html`
                <${NoteEditor}
                    note=${editingNote}
                    onSave=${saveNote}
                    onCancel=${backToList}
                    registerLeaveGuard=${(fn) => { leaveGuardRef.current = fn; }}
                    onExport=${exportAsImage}
                    exportRef=${exportRef}
                    key=${editingNote.id || editingNote.tempKey}
                />
            `}

            ${showDevices && user && html`
                <${DevicesModal}
                    user=${user}
                    currentDeviceId=${deviceId}
                    onClose=${() => setShowDevices(false)}
                />
            `}

            ${showChangePassword && user && html`
                <${SetPasswordModal}
                    mode="change"
                    onConfirm=${handleChangePassword}
                    onCancel=${() => setShowChangePassword(false)}
                />
            `}
        </div>
    `;
};

const root = createRoot(document.getElementById('root'));
root.render(html`<${App} />`);
