import React, { useState } from 'react';
import * as Lucide from 'lucide-react';
import htm from 'htm';
import { NoteType } from '../constants.js';
import { useDragSort } from './useDragSort.js';
import { CoverDialog } from './CoverDialog.js';

const html = htm.bind(React.createElement);

export const ListView = ({ notes, user, onLogin, onLogout, onOpenDevices, onChangePassword, onAdd, onEdit, onDelete, onSetCover, onReorder, onUndo, hasHistory }) => {
    const sort = useDragSort(notes, onReorder);
    const [showProfile, setShowProfile] = useState(false);
    const [menuNoteId, setMenuNoteId] = useState(null);   // nota con el menú ⋮ abierto
    const [coverNote, setCoverNote] = useState(null);     // nota en la ventana de portada
    const [brokenCovers, setBrokenCovers] = useState({}); // portadas que no cargan

    const menuItem = {
        width: '100%', justifyContent: 'flex-start', gap: '10px',
        padding: '10px 12px', borderRadius: '8px', fontSize: '14px', whiteSpace: 'nowrap'
    };

    return html`
        <${React.Fragment}>
            <div style=${{ padding: '20px', borderBottom: '1px solid #333', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style=${{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    ${user ? html`
                        <div style=${{ position: 'relative' }}>
                            <button onClick=${() => setShowProfile(!showProfile)}>
                                <img
                                    src=${user.photoURL || 'https://www.gravatar.com/avatar/000?d=mp'}
                                    referrerPolicy="no-referrer"
                                    style=${{ width: '32px', height: '32px', borderRadius: '16px', border: '2px solid var(--accent)' }}
                                />
                            </button>
                            ${showProfile && html`
                                <div style=${{
                                    position: 'absolute', top: '40px', left: 0, 
                                    background: '#222', padding: '12px', borderRadius: '12px',
                                    boxShadow: '0 8px 24px rgba(0,0,0,0.5)', zIndex: 100, width: '200px',
                                    textAlign: 'left', border: '1px solid #444'
                                }}>
                                    <div style=${{ fontSize: '14px', fontWeight: 'bold', marginBottom: '4px' }}>${user.displayName}</div>
                                    <div style=${{ fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '12px' }}>${user.email}</div>
                                    <button
                                        onClick=${() => { setShowProfile(false); onOpenDevices(); }}
                                        style=${{ color: 'var(--accent)', fontSize: '14px', width: '100%', justifyContent: 'flex-start', marginBottom: '8px' }}
                                    >
                                        <${Lucide.MonitorSmartphone} size=${16} style=${{ marginRight: '8px' }} /> Mis dispositivos
                                    </button>
                                    <button
                                        onClick=${() => { setShowProfile(false); onChangePassword(); }}
                                        style=${{ color: 'var(--accent)', fontSize: '14px', width: '100%', justifyContent: 'flex-start', marginBottom: '8px' }}
                                    >
                                        <${Lucide.KeyRound} size=${16} style=${{ marginRight: '8px' }} /> Cambiar contraseña
                                    </button>
                                    <button
                                        onClick=${() => { setShowProfile(false); onLogout(); }}
                                        style=${{ color: 'var(--danger)', fontSize: '14px', width: '100%', justifyContent: 'flex-start' }}
                                    >
                                        <${Lucide.LogOut} size=${16} style=${{ marginRight: '8px' }} /> Cerrar sesión
                                    </button>
                                </div>
                            `}
                        </div>
                    ` : html`
                        <button 
                            onClick=${onLogin}
                            style=${{ 
                                background: 'white', color: 'black', padding: '6px 12px', 
                                borderRadius: '8px', fontSize: '12px', fontWeight: 'bold',
                                display: 'flex', alignItems: 'center', gap: '6px'
                            }}
                        >
                            <img src="https://www.google.com/favicon.ico" width="12" height="12" />
                            Sign In
                        </button>
                    `}
                    <h1 style=${{ fontSize: '20px' }}>My Notes</h1>
                </div>
                <div style=${{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                    <button
                        onClick=${onUndo}
                        disabled=${!hasHistory}
                        title="Recuperar última nota borrada (Ctrl+Z)"
                        style=${{ color: hasHistory ? 'var(--text-primary)' : '#333', opacity: hasHistory ? 1 : 0.5 }}
                    >
                        <${Lucide.Undo2} size=${22} />
                    </button>
                </div>
            </div>
            
            <div className="scroll-container">
                ${notes.length === 0 ? html`
                    <div style=${{ textAlign: 'center', marginTop: '100px', color: 'var(--text-secondary)' }}>
                        <${Lucide.FileText} size=${48} style=${{ opacity: 0.3, marginBottom: '16px' }} />
                        <p>No notes yet</p>
                    </div>
                ` : html`
                    <div style=${{ display: 'grid', gap: '12px' }}>
                        ${notes.map((note, index) => {
                            const drag = sort.itemProps(note.id, index);
                            return html`
                            <div 
                                key=${note.id} 
                                ref=${drag.ref}
                                onClick=${() => {
                                    onEdit(note);
                                }}
                                style=${{ 
                                    position: 'relative',
                                    zIndex: menuNoteId === note.id ? 20 : 'auto',
                                    background: note.color || 'var(--card-bg)', 
                                    padding: '16px', 
                                    borderRadius: '12px',
                                    display: 'flex',
                                    justifyContent: 'space-between',
                                    alignItems: 'center',
                                    border: note.color ? '1px solid rgba(255,255,255,0.1)' : '1px solid transparent',
                                    ...drag.style
                                }}
                            >
                                ${note.coverUrl && !brokenCovers[note.coverUrl] && html`
                                    <img
                                        src=${note.coverUrl}
                                        referrerPolicy="no-referrer"
                                        onError=${() => setBrokenCovers(prev => ({ ...prev, [note.coverUrl]: true }))}
                                        style=${{
                                            width: '56px', height: '56px', borderRadius: '10px', objectFit: 'cover',
                                            flexShrink: 0, marginRight: '14px', background: '#2a2a2a'
                                        }}
                                    />
                                `}
                                <div style=${{ flex: 1, overflow: 'hidden' }}>
                                    <div style=${{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                        ${note.type === NoteType.TEXT && html`<${Lucide.Type} size=${16} color="var(--accent)" />`}
                                        ${note.type === NoteType.CHECKLIST && html`<${Lucide.CheckSquare} size=${16} color="var(--success)" />`}
                                        ${note.type === NoteType.LINKS && html`<${Lucide.Link} size=${16} color="#a855f7" />`}

                                        ${note.type === NoteType.TASKS && html`<${Lucide.ListTodo} size=${16} color="#ef4444" />`}
                                        <h3 style=${{ fontSize: '18px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                            ${note.title || 'Untitled'}
                                        </h3>
                                    </div>
                                    ${note.subtitle && html`
                                        <p style=${{ color: note.color ? 'rgba(255,255,255,0.7)' : 'var(--text-secondary)', fontSize: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginTop: '4px' }}>
                                            ${note.subtitle}
                                        </p>
                                    `}
                                </div>
                                <div style=${{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <button 
                                        onClick=${(e) => { e.stopPropagation(); setMenuNoteId(menuNoteId === note.id ? null : note.id); }}
                                        title="Opciones"
                                        style=${{ padding: '8px', color: note.color ? 'rgba(255,255,255,0.7)' : 'var(--text-secondary)' }}
                                    >
                                        <${Lucide.MoreVertical} size=${20} />
                                    </button>
                                    ${menuNoteId === note.id && html`
                                        <div
                                            onClick=${(e) => { e.stopPropagation(); setMenuNoteId(null); }}
                                            style=${{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1, cursor: 'default' }}
                                        ></div>
                                        <div
                                            onClick=${(e) => e.stopPropagation()}
                                            style=${{
                                                position: 'absolute', right: '48px', top: '50%', transform: 'translateY(-50%)', zIndex: 2,
                                                background: '#2a2a2a', border: '1px solid #444', borderRadius: '12px', padding: '6px',
                                                boxShadow: '0 10px 30px rgba(0,0,0,0.6)', minWidth: '190px',
                                                animation: 'dialogFade 0.12s ease-out'
                                            }}
                                        >
                                            ${!note._broken && html`
                                                <button
                                                    onClick=${() => { setMenuNoteId(null); setCoverNote(note); }}
                                                    style=${{ ...menuItem, color: 'var(--text-primary)' }}
                                                >
                                                    <${Lucide.Image} size=${18} /> ${note.coverUrl ? 'Cambiar portada' : 'Añadir portada'}
                                                </button>
                                            `}
                                            <button
                                                onClick=${() => { setMenuNoteId(null); onDelete(note.id); }}
                                                style=${{ ...menuItem, color: 'var(--danger)' }}
                                            >
                                                <${Lucide.Trash2} size=${18} /> Borrar nota
                                            </button>
                                        </div>
                                    `}
                                    <div 
                                        onPointerDown=${sort.handleProps(index).onPointerDown}
                                        onClick=${(e) => e.stopPropagation()}
                                        style=${{ ...sort.handleProps(index).style, color: note.color ? 'rgba(255,255,255,0.7)' : 'var(--text-secondary)', padding: '8px' }}
                                    >
                                        <${Lucide.Menu} size=${20} />
                                    </div>
                                </div>
                            </div>
                        `})}
                    </div>
                `}
            </div>

            ${coverNote && html`
                <${CoverDialog}
                    note=${coverNote}
                    onSave=${(url) => onSetCover(coverNote, url)}
                    onClose=${() => setCoverNote(null)}
                />
            `}

            <button 
                onClick=${onAdd}
                style=${{
                    position: 'absolute',
                    bottom: '30px',
                    right: '30px',
                    width: '60px',
                    height: '60px',
                    borderRadius: '30px',
                    background: 'var(--accent)',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                }}
            >
                <${Lucide.Plus} size=${32} />
            </button>
        </${React.Fragment}>
    `;
};