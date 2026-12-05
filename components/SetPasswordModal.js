import React, { useState } from 'react';
import * as Lucide from 'lucide-react';
import htm from 'htm';

const html = htm.bind(React.createElement);

const inputStyle = {
    background: '#252525', padding: '14px', borderRadius: '12px',
    fontSize: '18px', textAlign: 'center'
};

// mode: 'setup' (primera vez) o 'change' (cambiar contraseña)
export const SetPasswordModal = ({ mode, onConfirm, onCancel }) => {
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    const isSetup = mode === 'setup';

    const handleSubmit = async (e) => {
        if (e) e.preventDefault();
        if (password.length < 4) return setError("La contraseña debe tener al menos 4 caracteres.");
        if (password !== confirm) return setError("Las contraseñas no coinciden.");
        setBusy(true);
        try {
            await onConfirm(password);
        } catch (err) {
            console.error(err);
            setError("No se pudo guardar la contraseña. Revisa tu conexión.");
            setBusy(false);
        }
    };

    return html`
        <div style=${{
            position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
            background: isSetup ? 'var(--bg-color)' : 'rgba(0,0,0,0.9)', zIndex: 3000,
            display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
        }}>
            <form onSubmit=${handleSubmit} style=${{
                background: '#1e1e1e', padding: '28px', borderRadius: '20px',
                width: '100%', maxWidth: '380px', textAlign: 'center', border: '1px solid #333',
                animation: 'fadeIn 0.2s ease-out'
            }}>
                <div style=${{
                    width: '56px', height: '56px', borderRadius: '28px', margin: '0 auto 16px',
                    background: 'rgba(59,130,246,0.1)', color: 'var(--accent)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                }}>
                    <${Lucide.KeyRound} size=${28} />
                </div>
                <h2 style=${{ fontSize: '20px', marginBottom: '8px' }}>
                    ${isSetup ? 'Crea tu contraseña' : 'Cambiar contraseña'}
                </h2>
                <p style=${{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px', lineHeight: 1.5 }}>
                    ${isSetup
                        ? 'Tus notas se guardarán cifradas. Solo se pedirá la contraseña al entrar desde un navegador nuevo.'
                        : 'Tus otros dispositivos seguirán funcionando. La nueva contraseña se pedirá en navegadores nuevos.'}
                </p>

                <div style=${{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '12px' }}>
                    <input
                        type="password"
                        placeholder="Nueva contraseña"
                        autoComplete="new-password"
                        value=${password}
                        autoFocus
                        onChange=${(e) => { setPassword(e.target.value); setError(''); }}
                        style=${inputStyle}
                    />
                    <input
                        type="password"
                        placeholder="Repite la contraseña"
                        autoComplete="new-password"
                        value=${confirm}
                        onChange=${(e) => { setConfirm(e.target.value); setError(''); }}
                        style=${inputStyle}
                    />
                </div>

                <p style=${{ color: '#f59e0b', fontSize: '12px', marginBottom: '16px', lineHeight: 1.4 }}>
                    Si olvidas la contraseña y no tienes ningún dispositivo con la sesión abierta, no se podrán recuperar las notas.
                </p>

                ${error && html`<p style=${{ color: 'var(--danger)', fontSize: '13px', marginBottom: '12px' }}>${error}</p>`}

                <div style=${{ display: 'flex', gap: '10px' }}>
                    <button type="button" onClick=${onCancel} style=${{ flex: 1, padding: '14px', borderRadius: '12px', background: '#333' }}>
                        ${isSetup ? 'Cerrar sesión' : 'Cancelar'}
                    </button>
                    <button type="submit" disabled=${busy} style=${{
                        flex: 1, padding: '14px', borderRadius: '12px', background: 'var(--accent)',
                        fontWeight: 'bold', opacity: busy ? 0.6 : 1
                    }}>
                        ${busy ? 'Guardando...' : 'Guardar'}
                    </button>
                </div>
            </form>
        </div>
    `;
};
