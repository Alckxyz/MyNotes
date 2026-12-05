import React, { useState, useRef } from 'react';
import * as Lucide from 'lucide-react';
import htm from 'htm';
import { NoteType, DEFAULT_SETTINGS } from '../constants.js';
import { LinkSettings } from './LinkSettings.js';
import { NoteHeader } from './NoteHeader.js';
import { ColorPicker } from './ColorPicker.js';
import { ConfirmDialog } from './ConfirmDialog.js';
import { TextEditor } from './editors/TextEditor.js';
import { ChecklistEditor } from './editors/ChecklistEditor.js';
import { LinkEditor } from './editors/LinkEditor.js';

import { TasksEditor } from './editors/TasksEditor.js';

const html = htm.bind(React.createElement);

export const NoteEditor = ({ note, onSave, onCancel, onExport, exportRef, registerLeaveGuard }) => {
    // Ensure default settings exist
    const initialNote = {
        ...note,
        settings: note.settings || { ...DEFAULT_SETTINGS }
    };
    
    // Migration: Ensure TEXT note content is handled as a single string (HTML) for the unified editor
    const migratedNote = {
        ...initialNote,
        content: (initialNote.type === NoteType.TEXT && Array.isArray(initialNote.content))
            ? initialNote.content.map(block => {
                if (block.type === 'subtitle') return `<h3>${block.text}</h3>`;
                if (block.type === 'bullet') return `<ul><li>${block.text}</li></ul>`;
                if (block.type === 'number') return `<ol><li>${block.text}</li></ol>`;
                if (block.type === 'copyable' || block.type === 'copy') {
                    const t = String(block.text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
                    return `<p><span class="copy-chip" contenteditable="false">${t}</span></p>`;
                }
                if (block.type === 'todo') return `<p>${block.checked ? '☑' : '☐'} ${block.text}</p>`;
                return `<p>${block.text}</p>`;
            }).join('')
            : initialNote.content
    };
    const [localNote, setLocalNote] = useState(migratedNote);
    const [savedSnapshot, setSavedSnapshot] = useState(() => JSON.stringify(migratedNote));
    const [saveState, setSaveState] = useState('idle'); // idle | saving | saved | error
    const saveTimer = React.useRef(null);

    // Guardar sin salir de la nota
    const handleSave = async () => {
        if (saveState === 'saving') return false;
        const toSave = localNote;
        setSaveState('saving');
        clearTimeout(saveTimer.current);
        try {
            const id = await onSave(toSave);
            // Si la nota era nueva, a partir de ahora se actualiza (no se duplica)
            setLocalNote(prev => ({ ...prev, id }));
            setSavedSnapshot(JSON.stringify({ ...toSave, id }));
            setSaveState('saved');
            saveTimer.current = setTimeout(() => setSaveState('idle'), 1800);
            return true;
        } catch (e) {
            console.error("Error al guardar:", e);
            setSaveState('error');
            saveTimer.current = setTimeout(() => setSaveState('idle'), 1800);
            return false;
        }
    };
    React.useEffect(() => () => clearTimeout(saveTimer.current), []);

    // ---- Salir de la nota ----
    const [showLeaveDialog, setShowLeaveDialog] = useState(false);
    const [leaveError, setLeaveError] = useState('');
    const hasChanges = () => JSON.stringify(localNote) !== savedSnapshot;

    // Devuelve true si se puede salir ya; si hay cambios, muestra la ventana y devuelve false
    const tryLeave = () => {
        if (!hasChanges()) return true;
        setLeaveError('');
        setShowLeaveDialog(true);
        return false;
    };

    // El botón "Atrás" del celular / navegador usa la misma comprobación
    if (registerLeaveGuard) registerLeaveGuard(tryLeave);
    React.useEffect(() => () => registerLeaveGuard && registerLeaveGuard(null), []);

    const handleCancel = () => {
        if (tryLeave()) onCancel();
    };

    const saveAndLeave = async () => {
        if (await handleSave()) {
            setShowLeaveDialog(false);
            onCancel();
        } else {
            setLeaveError('No se pudo guardar. Revisa tu conexión.');
        }
    };
    const [history, setHistory] = useState([]);
    const [showHidden, setShowHidden] = useState(false);
    const [showSettings, setShowSettings] = useState(false);
    const [showColorPicker, setShowColorPicker] = useState(false);

    // Deshacer del editor de texto (tiene su propio historial)
    const textUndoRef = useRef(null);
    const [textCanUndo, setTextCanUndo] = useState(false);
    const isText = localNote.type === NoteType.TEXT;

    const pushHistory = () => {
        setHistory(prev => [JSON.parse(JSON.stringify(localNote)), ...prev].slice(0, 50));
    };

    const undo = () => {
        if (isText) { textUndoRef.current?.undo(); return; }
        if (history.length === 0) return;
        const [lastState, ...rest] = history;
        setLocalNote(lastState);
        setHistory(rest);
    };

    React.useEffect(() => {
        const handleKeyDown = (e) => {
            const el = document.activeElement;
            const typing = el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
            if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !typing) {
                e.preventDefault();
                undo();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [history, localNote]);



    const updateField = (field, value) => {
        // value puede ser una función (prev => nuevo) para evitar usar datos viejos
        setLocalNote(prev => ({
            ...prev,
            [field]: typeof value === 'function' ? value(prev[field]) : value
        }));
    };

    const updateSettings = (setting, value) => {
        pushHistory();
        setLocalNote(prev => ({
            ...prev,
            settings: { ...prev.settings, [setting]: value }
        }));
    };

    const restoreChecklist = () => {
        pushHistory();
        setLocalNote(prev => ({
            ...prev,
            content: prev.content.map(item => ({ 
                ...item, 
                checked: false,
                quantity: item.originalQuantity || '',
                unit: item.originalUnit || ''
            }))
        }));
    };

    const addItem = () => {
        pushHistory();
        const newItem = localNote.type === NoteType.CHECKLIST 
            ? { 
                id: Date.now(), 
                text: '', 
                checked: false, 
                quantity: '', 
                unit: '', 
                originalQuantity: '', 
                originalUnit: '',
                extraText: '',
                isTextMode: false
              }
            : { id: Date.now(), imageUrl: '', linkUrl: '', siteName: '', description: '' };
        
        setLocalNote(prev => ({
            ...prev,
            content: [...prev.content, newItem]
        }));
    };

    const updateItem = (id, field, value) => {
        // To avoid history bloat on typing, we don't push history for text/quantity updates here
        // usually structural changes (reorder, delete, add) are prioritized for "undo button"
        setLocalNote(prev => ({
            ...prev,
            content: prev.content.map(item => 
                item.id === id ? { ...item, [field]: value } : item
            )
        }));
    };



    const removeItem = (id) => {
        pushHistory();
        setLocalNote(prev => ({
            ...prev,
            content: prev.content.filter(item => item.id !== id)
        }));
    };

    const handleExport = () => {
        setShowHidden(true);
        setTimeout(async () => {
            await onExport(localNote);
            setShowHidden(false);
        }, 100);
    };

    return html`
        <div style=${{ flex: 1, display: 'flex', flexDirection: 'column', position: 'relative', minHeight: 0 }}>
            <${NoteHeader} 
                note=${localNote} 
                onSave=${handleSave}
                saveState=${saveState}
                onCancel=${handleCancel} 
                onUndo=${undo}
                canUndo=${isText ? textCanUndo : history.length > 0}
                onToggleColorPicker=${() => setShowColorPicker(!showColorPicker)}
                onToggleSettings=${() => setShowSettings(true)}
                onExport=${handleExport}
            />

            ${showSettings && html`
                <${LinkSettings} 
                    settings=${localNote.settings} 
                    updateSettings=${updateSettings} 
                    onClose=${() => setShowSettings(false)} 
                />
            `}



            ${showColorPicker && html`
                <${ColorPicker} 
                    currentColor=${localNote.color} 
                    onSelect=${(color) => updateField('color', color)} 
                    onClose=${() => setShowColorPicker(false)} 
                />
            `}

            <div className="scroll-container">
                <input 
                    placeholder="Note Title" 
                    value=${localNote.title}
                    onChange=${(e) => updateField('title', e.target.value)}
                    style=${{ fontSize: '36px', fontWeight: '800', marginBottom: '12px', letterSpacing: '-0.5px' }}
                />
                <input 
                    placeholder="Subtitle" 
                    value=${localNote.subtitle}
                    onChange=${(e) => updateField('subtitle', e.target.value)}
                    style=${{ fontSize: '18px', color: 'var(--text-secondary)', marginBottom: '24px' }}
                />

                ${localNote.type === NoteType.TEXT && html`
                    <${TextEditor} 
                        content=${localNote.content} 
                        onChange=${(val) => updateField('content', val)} 
                        undoRef=${textUndoRef}
                        onHistoryChange=${({ canUndo }) => setTextCanUndo(canUndo)}
                    />
                `}

                ${localNote.type === NoteType.CHECKLIST && html`
                    <${ChecklistEditor} 
                        content=${localNote.content}
                        onUpdateItem=${updateItem}
                        onRemoveItem=${removeItem}
                        onAddItem=${addItem}
                        onRestore=${restoreChecklist}
                        onReorder=${(newContent) => { pushHistory(); updateField('content', newContent); }}
                    />
                `}

                ${localNote.type === NoteType.LINKS && html`
                    <${LinkEditor} 
                        content=${localNote.content}
                        settings=${localNote.settings}
                        onUpdateItem=${updateItem}
                        onRemoveItem=${removeItem}
                        onAddItem=${addItem}
                        onUpdateContent=${(newContent) => { pushHistory(); updateField('content', newContent); }}
                    />
                `}



                ${localNote.type === NoteType.TASKS && html`
                    <${TasksEditor} 
                        content=${localNote.content}
                        onUpdateContent=${(newContent) => { pushHistory(); updateField('content', newContent); }}
                    />
                `}
            </div>

            ${showLeaveDialog && html`
                <${ConfirmDialog}
                    icon=${html`<${Lucide.AlertTriangle} size=${26} />`}
                    title="Cambios sin guardar"
                    message="Si sales ahora, perderás los cambios que hiciste en esta nota."
                    error=${leaveError}
                    onClose=${() => setShowLeaveDialog(false)}
                    actions=${[
                        { label: saveState === 'saving' ? 'Guardando...' : 'Guardar y salir', variant: 'primary', onClick: saveAndLeave, disabled: saveState === 'saving' },
                        { label: 'Salir sin guardar', variant: 'danger', onClick: () => { setShowLeaveDialog(false); onCancel(); } },
                        { label: 'Seguir editando', variant: 'plain', onClick: () => setShowLeaveDialog(false) }
                    ]}
                />
            `}

            <div className="export-hidden" ref=${exportRef}>
                <div style=${{ display: 'flex', flexDirection: 'column' }}>
                    ${localNote.type === NoteType.CHECKLIST && localNote.content
                        .filter(item => !item.checked)
                        .map(item => html`
                        <div key=${item.id} className="item" style=${{ 
                            display: 'flex', 
                            alignItems: 'flex-start', 
                            gap: '4px',
                            marginBottom: '2px'
                        }}>
                           <span style=${{ 
                                fontWeight: '400', 
                                color: '#000000',
                                wordBreak: 'break-word',
                                lineHeight: '1.2'
                           }}>${item.text || ''}</span>
                           ${item.isTextMode && item.extraText ? html`
                             <span style=${{ fontSize: '18px', fontWeight: 'bold', color: '#3b82f6', marginLeft: '6px' }}>${item.extraText}</span>
                           ` : (item.quantity && html`
                             <div style=${{ 
                                display: 'flex', 
                                alignItems: 'center', 
                                gap: '4px', 
                                marginLeft: '6px'
                             }}>
                                <span style=${{ fontSize: '18px', fontWeight: '400', color: '#000000' }}>${item.quantity}</span>
                                <span style=${{ fontSize: '18px', color: '#000000' }}>${item.unit}</span>
                             </div>
                           `)}
                        </div>
                    `)}

                </div>
            </div>
        </div>
    `;
};