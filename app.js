import React, { useState, useRef, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import * as htmlToImage from 'html-to-image';
import htm from 'htm';
import * as Lucide from 'lucide-react';

import { ListView } from './components/ListView.js';
import { TypePicker } from './components/TypePicker.js';
import { NoteEditor } from './components/NoteEditor.js';
import { DevicesModal } from './components/DevicesModal.js';
import {
    auth,
    loginGoogle,
    logout,
    forceLogout,
    subscribeToNotes,
    createFirebaseNote,
    updateFirebaseNote,
    deleteFirebaseNote,
    restoreFirebaseNote,
    saveNotesOrder,
    registerDevice,
    watchThisDevice
} from './firebase.js';

const html = htm.bind(React.createElement);

// true si el usuario está escribiendo en un campo (para no robarle Ctrl+Z).
const isTyping = () => {
    const el = document.activeElement;
    return el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
};

const App = () => {
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);
    const [notes, setNotes] = useState([]);
    const [deletedStack, setDeletedStack] = useState([]); // notas borradas, para "Deshacer"
    const [view, setView] = useState('list'); // list, create-picker, edit
    const [editingNote, setEditingNote] = useState(null);
    const [deviceId, setDeviceId] = useState(null);
    const [showDevices, setShowDevices] = useState(false);
    const exportRef = useRef(null);

    // Sesión
    useEffect(() => {
        return auth.onAuthStateChanged((u) => {
            setUser(u);
            setAuthLoading(false);
            if (!u) {
                setNotes([]);
                setDeletedStack([]);
                setEditingNote(null);
                setView('list');
                setShowDevices(false);
                setDeviceId(null);
            }
        });
    }, []);

    // Registrar este dispositivo y salir si lo cierran desde otro
    useEffect(() => {
        if (!user) return;
        let unwatch = null;
        let cancelled = false;
        registerDevice(user.uid)
            .then((id) => {
                if (cancelled) return;
                setDeviceId(id);
                unwatch = watchThisDevice(user.uid, id, () => {
                    setNotes([]);
                    forceLogout();
                    alert("Se cerró la sesión en este dispositivo desde otro dispositivo.");
                });
            })
            .catch((e) => console.error("No se pudo registrar el dispositivo:", e));
        return () => {
            cancelled = true;
            if (unwatch) unwatch();
        };
    }, [user]);

    // Notas
    useEffect(() => {
        if (!user) return;
        return subscribeToNotes(user.uid, setNotes);
    }, [user]);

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
            if (view === 'list' && (e.ctrlKey || e.metaKey) && e.key === 'z' && !isTyping()) {
                e.preventDefault();
                undo();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [view, deletedStack, user]);

    const startCreate = () => {
        if (!user) return alert("Inicia sesión para crear notas.");
        setView('create-picker');
    };

    const createNote = (type) => {
        setEditingNote({
            id: null, // aún no existe en Firebase
            tempKey: Date.now(),
            type,
            title: '',
            subtitle: '',
            content: type === 'text' ? '' : [],
        });
        setView('edit');
    };

    const saveNote = async (updatedNote) => {
        if (!user) return alert("Debes iniciar sesión para guardar.");
        setView('list');
        setEditingNote(null);
        const { tempKey, ...note } = updatedNote;
        try {
            if (note.id) {
                await updateFirebaseNote(user.uid, note.id, note);
            } else {
                await createFirebaseNote(user.uid, note);
            }
        } catch (e) {
            console.error("Error al guardar:", e);
            alert("No se pudo guardar la nota. Revisa tu conexión.");
        }
    };

    const reorderNotes = async (newNotes) => {
        if (!user) return;
        setNotes(newNotes); // se ve al instante
        try {
            await saveNotesOrder(user.uid, newNotes);
        } catch (e) {
            console.error("Error al guardar el orden:", e);
        }
    };

    const editNote = (note) => {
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

    if (authLoading) {
        return html`
            <div style=${{ height: '100dvh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-color)' }}>
                <div style=${{ textAlign: 'center' }}>
                    <${Lucide.Loader2} className="spin" size=${48} style=${{ marginBottom: '16px', color: 'var(--accent)' }} />
                    <p>Cargando sesión...</p>
                </div>
            </div>
        `;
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
                    onAdd=${startCreate}
                    onEdit=${editNote}
                    onDelete=${deleteNote}
                    onReorder=${reorderNotes}
                    onUndo=${undo}
                    hasHistory=${deletedStack.length > 0}
                />
            `}

            ${view === 'create-picker' && html`
                <${TypePicker}
                    onSelect=${createNote}
                    onCancel=${() => setView('list')}
                />
            `}

            ${view === 'edit' && editingNote && html`
                <${NoteEditor}
                    note=${editingNote}
                    onSave=${saveNote}
                    onCancel=${() => { setView('list'); setEditingNote(null); }}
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
        </div>
    `;
};

const root = createRoot(document.getElementById('root'));
root.render(html`<${App} />`);
