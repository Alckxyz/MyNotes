import React, { useState } from 'react';
import * as Lucide from 'lucide-react';
import htm from 'htm';

const html = htm.bind(React.createElement);

// Se muestra solo en navegadores nuevos (o cerrados desde "Mis dispositivos").
export const UnlockScreen = ({ onUnlock, onForgot, onLogout }) => {
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [showForgot, setShowForgot] = useState(false);
    const [wipeText, setWipeText] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!password) return;
        setBusy(true);
        setError('');
        try {
            await onUnlock(password);
        } catch (err) {
            setError(err.message === 'Contraseña incorrecta' ? 'Contraseña incorrecta.' : 'No se pudo entrar. Revisa tu conexión.');
            setBusy(false);
        }
    };

    const handleWipe = async () => {
        setBusy(true);
        try {
            await onForgot();
        } catch (err) {
            console.error(err);
            setError('No se pudo borrar. Revisa tu conexión.');
            setBusy(false);
        }
    };

    return html`
        <div style=${{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: 'var(--bg-color)', zIndex: 2000,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
        }}>
            <div style=${{
                background: '#1e1e1e', padding: '28px', borderRadius: '20px',
                width: '100%', maxWidth: '380px', textAlign: 'center', border: '1px solid #333',
                animation: 'fadeIn 0.2s ease-out'
            }}>
                ${!showForgot ? html`
                    <div style=${{
                        width: '56px', height: '56px', borderRadius: '28px', margin: '0 auto 16px',
                        background: 'rgba(59,130,246,0.1)', color: 'var(--accent)',
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}>
                        <${Lucide.Lock} size=${28} />
                    </div>
                    <h2 style=${{ fontSize: '20px', marginBottom: '8px' }}>Navegador nuevo</h2>
                    <p style=${{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px', lineHeight: 1.5 }}>
                        Escribe tu contraseña para abrir tus notas. Este navegador quedará en "Mis dispositivos" y no volverá a pedirla.
                    </p>

                    <form onSubmit=${handleSubmit} style=${{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <input
                            type="password"
                            placeholder="Contraseña"
                            autoComplete="current-password"
                            value=${password}
                            autoFocus
                            onChange=${(e) => { setPassword(e.target.value); setError(''); }}
                            style=${{ background: '#252525', padding: '14px', borderRadius: '12px', fontSize: '18px', textAlign: 'center' }}
                        />
                        ${error && html`<p style=${{ color: 'var(--danger)', fontSize: '13px' }}>${error}</p>`}
                        <button type="submit" disabled=${busy} style=${{
                            background: 'var(--accent)', padding: '14px', borderRadius: '12px',
                            fontWeight: 'bold', opacity: busy ? 0.6 : 1
                        }}>
                            ${busy ? 'Comprobando...' : 'Entrar'}
                        </button>
                    </form>

                    <button onClick=${() => setShowForgot(true)} style=${{ margin: '20px auto 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
                        Olvidé mi contraseña
                    </button>
                    <button onClick=${onLogout} style=${{ margin: '12px auto 0', color: 'var(--text-secondary)', fontSize: '13px' }}>
                        Cerrar sesión
                    </button>
                ` : html`
                    <div style=${{ color: 'var(--danger)', marginBottom: '12px', display: 'flex', justifyContent: 'center' }}>
                        <${Lucide.AlertTriangle} size=${36} />
                    </div>
                    <h2 style=${{ fontSize: '20px', marginBottom: '12px' }}>¿Olvidaste la contraseña?</h2>
                    <p style=${{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '12px', lineHeight: 1.5 }}>
                        Si tienes otro dispositivo con la app abierta, ve allí y usa <b>Cambiar contraseña</b> en el menú de tu foto. Así no pierdes nada.
                    </p>
                    <p style=${{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '16px', lineHeight: 1.5 }}>
                        Si no tienes ninguno, la única opción es <b style=${{ color: 'var(--danger)' }}>borrar todas tus notas</b> y empezar de cero. Para confirmar, escribe BORRAR:
                    </p>
                    <input
                        placeholder="BORRAR"
                        value=${wipeText}
                        onChange=${(e) => setWipeText(e.target.value)}
                        style=${{ background: '#252525', padding: '12px', borderRadius: '12px', fontSize: '16px', textAlign: 'center', marginBottom: '12px' }}
                    />
                    ${error && html`<p style=${{ color: 'var(--danger)', fontSize: '13px', marginBottom: '12px' }}>${error}</p>`}
                    <div style=${{ display: 'flex', gap: '10px' }}>
                        <button onClick=${() => { setShowForgot(false); setWipeText(''); }} style=${{ flex: 1, padding: '14px', borderRadius: '12px', background: '#333' }}>
                            Volver
                        </button>
                        <button
                            onClick=${handleWipe}
                            disabled=${wipeText.trim().toUpperCase() !== 'BORRAR' || busy}
                            style=${{
                                flex: 1, padding: '14px', borderRadius: '12px', background: 'var(--danger)', fontWeight: 'bold',
                                opacity: (wipeText.trim().toUpperCase() !== 'BORRAR' || busy) ? 0.4 : 1
                            }}
                        >
                            Borrar todo
                        </button>
                    </div>
                `}
            </div>
        </div>
    `;
};
