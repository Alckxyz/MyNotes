import React, { useState, useEffect } from 'react';
import * as Lucide from 'lucide-react';
import htm from 'htm';

const html = htm.bind(React.createElement);

// Ventana para poner, cambiar o quitar la portada (imagen por URL) de una nota.
export const CoverDialog = ({ note, onSave, onClose }) => {
    const [url, setUrl] = useState(note.coverUrl || '');
    const [status, setStatus] = useState(note.coverUrl ? 'loading' : 'empty'); // empty | loading | ok | error
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const clean = url.trim();

    const save = async (value) => {
        setBusy(true);
        try {
            await onSave(value);
            onClose();
        } catch (e) {
            console.error(e);
            setBusy(false);
            alert("No se pudo guardar la portada. Revisa tu conexión.");
        }
    };

    const btn = {
        width: '100%', padding: '13px', borderRadius: '12px', fontSize: '15px'
    };

    return html`
        <div
            onClick=${onClose}
            style=${{
                position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 4000,
                background: 'rgba(0, 0, 0, 0.6)', backdropFilter: 'blur(3px)', WebkitBackdropFilter: 'blur(3px)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px',
                animation: 'dialogFade 0.15s ease-out'
            }}
        >
            <div
                onClick=${(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                style=${{
                    background: '#1e1e1e', border: '1px solid #333', borderRadius: '20px',
                    padding: '22px', width: '100%', maxWidth: '360px',
                    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6)',
                    animation: 'dialogPop 0.2s cubic-bezier(0.2, 0.9, 0.3, 1.2)'
                }}
            >
                <h3 style=${{ fontSize: '18px', marginBottom: '4px' }}>Portada</h3>
                <p style=${{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '14px' }}>
                    ${note.title || 'Untitled'}
                </p>

                <div style=${{
                    width: '100%', height: '160px', borderRadius: '12px', overflow: 'hidden',
                    background: '#252525', border: '1px solid #333', marginBottom: '12px',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#555'
                }}>
                    ${clean ? html`
                        <img
                            key=${clean}
                            src=${clean}
                            referrerPolicy="no-referrer"
                            onLoad=${() => setStatus('ok')}
                            onError=${() => setStatus('error')}
                            style=${{ width: '100%', height: '100%', objectFit: 'cover', display: status === 'error' ? 'none' : 'block' }}
                        />
                    ` : null}
                    ${(!clean || status === 'error') && html`
                        <div style=${{ textAlign: 'center', fontSize: '13px', padding: '12px' }}>
                            <${Lucide.Image} size=${32} style=${{ marginBottom: '6px' }} />
                            <div>${status === 'error' && clean ? 'No se pudo cargar la imagen. Revisa la URL.' : 'Vista previa'}</div>
                        </div>
                    `}
                </div>

                <input
                    autoFocus
                    placeholder="URL de imagen..."
                    value=${url}
                    onChange=${(e) => { setUrl(e.target.value); setStatus(e.target.value.trim() ? 'loading' : 'empty'); }}
                    onKeyDown=${(e) => { if (e.key === 'Enter' && clean && status !== 'error') save(clean); }}
                    style=${{ background: '#252525', padding: '12px', borderRadius: '10px', fontSize: '14px', marginBottom: '14px' }}
                />

                <div style=${{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    <button
                        onClick=${() => save(clean)}
                        disabled=${!clean || status === 'error' || busy}
                        style=${{ ...btn, background: 'var(--accent)', fontWeight: 'bold', opacity: (!clean || status === 'error' || busy) ? 0.5 : 1 }}
                    >
                        ${busy ? 'Guardando...' : 'Guardar portada'}
                    </button>
                    ${note.coverUrl && html`
                        <button
                            onClick=${() => save('')}
                            disabled=${busy}
                            style=${{ ...btn, background: 'rgba(239, 68, 68, 0.12)', color: 'var(--danger)', border: '1px solid rgba(239, 68, 68, 0.4)' }}
                        >
                            Quitar portada
                        </button>
                    `}
                    <button onClick=${onClose} style=${{ ...btn, background: '#2a2a2a' }}>Cancelar</button>
                </div>
            </div>
            <style>${`
                @keyframes dialogFade { from { opacity: 0; } to { opacity: 1; } }
                @keyframes dialogPop {
                    from { opacity: 0; transform: scale(0.9) translateY(10px); }
                    to { opacity: 1; transform: scale(1) translateY(0); }
                }
            `}</style>
        </div>
    `;
};
