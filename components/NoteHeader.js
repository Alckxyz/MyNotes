import React from 'react';
import * as Lucide from 'lucide-react';
import htm from 'htm';
import { NoteType } from '../constants.js';

const html = htm.bind(React.createElement);

export const NoteHeader = ({ 
    note, 
    onSave, 
    onCancel, 
    onUndo, 
    onToggleColorPicker, 
    onToggleSettings, 
    onExport,
    canUndo,
    saveState = 'idle'
}) => {
    const saveLook = {
        idle:   { bg: 'var(--accent)',  icon: null,                                                    label: 'Save' },
        saving: { bg: 'var(--accent)',  icon: html`<${Lucide.Loader2} size=${16} className="spin" />`, label: 'Guardando' },
        saved:  { bg: 'var(--success)', icon: html`<${Lucide.Check} size=${16} />`,                    label: 'Guardado' },
        error:  { bg: 'var(--danger)',  icon: html`<${Lucide.AlertCircle} size=${16} />`,              label: 'Error' }
    }[saveState];

    return html`
        <div style=${{ padding: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #333', flexShrink: 0 }}>
            <button onClick=${onCancel} style=${{ padding: '8px' }}>
                <${Lucide.X} size=${24} />
            </button>
            <div style=${{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button 
                    onClick=${() => { onToggleColorPicker(); }} 
                    style=${{ padding: '8px', color: note.color || 'var(--text-secondary)' }}
                >
                    <${Lucide.Palette} size=${24} />
                </button>
                ${note.type === NoteType.LINKS && html`
                    <button onClick=${() => { onToggleSettings(); }} style=${{ padding: '8px', color: 'var(--text-secondary)' }}>
                        <${Lucide.Settings} size=${24} />
                    </button>
                `}
                <button 
                    onClick=${onUndo} 
                    disabled=${!canUndo}
                    title="Undo (Ctrl+Z)"
                    style=${{ padding: '8px', color: !canUndo ? '#333' : 'var(--text-secondary)' }}
                >
                    <${Lucide.Undo2} size=${24} />
                </button>
                ${note.type === NoteType.CHECKLIST && html`
                    <button onClick=${onExport} style=${{ padding: '8px', color: 'var(--text-secondary)' }}>
                        <${Lucide.Download} size=${24} />
                    </button>
                `}
                <button 
                    onClick=${onSave}
                    disabled=${saveState === 'saving'}
                    title=${saveState === 'error' ? 'No se pudo guardar. Revisa tu conexión.' : 'Guardar'}
                    className=${saveState === 'saved' ? 'save-pop' : ''}
                    key=${saveState}
                    style=${{
                        background: saveLook.bg, padding: '8px 16px', borderRadius: '8px', fontWeight: 'bold',
                        gap: '6px', minWidth: '110px', transition: 'background 0.25s'
                    }}
                >
                    ${saveLook.icon}${saveLook.label}
                </button>
            </div>
        </div>
    `;
};