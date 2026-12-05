import React, { useEffect } from 'react';
import htm from 'htm';

const html = htm.bind(React.createElement);

// Ventana de confirmación con el estilo de la app (en lugar del aviso del navegador).
// actions: [{ label, onClick, variant: 'primary' | 'danger' | 'plain', disabled }]
export const ConfirmDialog = ({ icon, title, message, actions, onClose, error }) => {
    useEffect(() => {
        const onKey = (e) => { if (e.key === 'Escape') onClose(); };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [onClose]);

    const colors = {
        primary: { background: 'var(--accent)', color: 'white', fontWeight: 'bold' },
        danger: { background: 'rgba(239, 68, 68, 0.12)', color: 'var(--danger)', border: '1px solid rgba(239, 68, 68, 0.4)' },
        plain: { background: '#2a2a2a', color: 'var(--text-primary)' }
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
                    padding: '24px', width: '100%', maxWidth: '340px', textAlign: 'center',
                    boxShadow: '0 20px 50px rgba(0, 0, 0, 0.6)',
                    animation: 'dialogPop 0.2s cubic-bezier(0.2, 0.9, 0.3, 1.2)'
                }}
            >
                ${icon && html`
                    <div style=${{
                        width: '52px', height: '52px', borderRadius: '26px', margin: '0 auto 14px',
                        background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>${icon}</div>
                `}
                <h3 style=${{ fontSize: '18px', marginBottom: '8px' }}>${title}</h3>
                ${message && html`
                    <p style=${{ color: 'var(--text-secondary)', fontSize: '14px', lineHeight: 1.5, marginBottom: '20px' }}>${message}</p>
                `}
                ${error && html`
                    <p style=${{ color: 'var(--danger)', fontSize: '13px', marginBottom: '12px' }}>${error}</p>
                `}
                <div style=${{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    ${actions.map((a, i) => html`
                        <button
                            key=${i}
                            onClick=${a.onClick}
                            disabled=${a.disabled}
                            style=${{
                                width: '100%', padding: '13px', borderRadius: '12px', fontSize: '15px',
                                opacity: a.disabled ? 0.6 : 1, gap: '8px',
                                ...colors[a.variant || 'plain']
                            }}
                        >
                            ${a.label}
                        </button>
                    `)}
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
