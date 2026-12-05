import React, { useState, useEffect } from 'react';
import * as Lucide from 'lucide-react';
import htm from 'htm';
import { subscribeToDevices, revokeDevice } from '../firebase.js';

const html = htm.bind(React.createElement);

const timeAgo = (ts) => {
    const ms = ts?.toMillis ? ts.toMillis() : null;
    if (!ms) return 'ahora';
    const min = Math.floor((Date.now() - ms) / 60000);
    if (min < 1) return 'ahora';
    if (min < 60) return `hace ${min} min`;
    const h = Math.floor(min / 60);
    if (h < 24) return `hace ${h} h`;
    const d = Math.floor(h / 24);
    return d === 1 ? 'hace 1 día' : `hace ${d} días`;
};

const deviceIcon = (name = '') => {
    if (/Android|iPhone/.test(name)) return Lucide.Smartphone;
    if (/iPad/.test(name)) return Lucide.Tablet;
    return Lucide.Monitor;
};

export const DevicesModal = ({ user, currentDeviceId, onClose }) => {
    const [devices, setDevices] = useState(null);
    const [busyId, setBusyId] = useState(null);

    useEffect(() => subscribeToDevices(user.uid, setDevices), [user]);

    const others = (devices || []).filter(d => d.id !== currentDeviceId);
    const current = (devices || []).find(d => d.id === currentDeviceId);

    const closeOne = async (device) => {
        if (!confirm(`¿Cerrar la sesión en "${device.name}"?`)) return;
        setBusyId(device.id);
        try {
            await revokeDevice(user.uid, device.id);
        } catch (e) {
            console.error(e);
            alert("No se pudo cerrar la sesión de ese dispositivo.");
        }
        setBusyId(null);
    };

    const closeAllOthers = async () => {
        if (!confirm(`¿Cerrar la sesión en los otros ${others.length} dispositivos?`)) return;
        setBusyId('all');
        try {
            await Promise.all(others.map(d => revokeDevice(user.uid, d.id)));
        } catch (e) {
            console.error(e);
            alert("No se pudieron cerrar todas las sesiones.");
        }
        setBusyId(null);
    };

    const row = (device, isCurrent) => {
        const Icon = deviceIcon(device.name);
        return html`
            <div key=${device.id} style=${{
                display: 'flex', alignItems: 'center', gap: '12px',
                background: '#252525', padding: '12px', borderRadius: '12px'
            }}>
                <${Icon} size=${24} style=${{ color: isCurrent ? 'var(--accent)' : 'var(--text-secondary)', flexShrink: 0 }} />
                <div style=${{ flex: 1, minWidth: 0 }}>
                    <div style=${{ fontWeight: 'bold', fontSize: '15px' }}>${device.name || 'Dispositivo'}</div>
                    <div style=${{ fontSize: '12px', color: isCurrent ? 'var(--success)' : 'var(--text-secondary)' }}>
                        ${isCurrent ? 'Este dispositivo' : `Usado ${timeAgo(device.lastSeen)}`}
                    </div>
                </div>
                ${!isCurrent && html`
                    <button
                        onClick=${() => closeOne(device)}
                        disabled=${busyId !== null}
                        style=${{
                            color: 'var(--danger)', border: '1px solid var(--danger)',
                            padding: '6px 10px', borderRadius: '8px', fontSize: '13px',
                            opacity: busyId !== null ? 0.5 : 1, flexShrink: 0
                        }}
                    >
                        ${busyId === device.id ? 'Cerrando...' : 'Cerrar sesión'}
                    </button>
                `}
            </div>
        `;
    };

    return html`
        <div
            onClick=${onClose}
            style=${{
                position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
                background: 'rgba(0,0,0,0.85)', zIndex: 1000,
                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '20px'
            }}
        >
            <div
                onClick=${(e) => e.stopPropagation()}
                style=${{
                    background: '#1e1e1e', padding: '24px', borderRadius: '16px',
                    width: '100%', maxWidth: '420px', maxHeight: '90vh', overflowY: 'auto',
                    border: '1px solid #333', animation: 'fadeIn 0.2s ease-out'
                }}
            >
                <div style=${{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <h3 style=${{ fontSize: '20px' }}>Mis dispositivos</h3>
                    <button onClick=${onClose}><${Lucide.X} size=${24} /></button>
                </div>
                <p style=${{ color: 'var(--text-secondary)', fontSize: '13px', marginBottom: '20px' }}>
                    Si pierdes un dispositivo, cierra su sesión aquí. Se saldrá en cuanto tenga internet y, para volver a entrar, pedirá tu contraseña.
                </p>

                ${devices === null ? html`
                    <p style=${{ color: 'var(--text-secondary)', textAlign: 'center' }}>Cargando...</p>
                ` : html`
                    <div style=${{ display: 'grid', gap: '8px' }}>
                        ${current && row(current, true)}
                        ${others.map(d => row(d, false))}
                        ${others.length === 0 && html`
                            <p style=${{ color: 'var(--text-secondary)', fontSize: '13px', textAlign: 'center', marginTop: '8px' }}>
                                No hay otros dispositivos con tu sesión abierta.
                            </p>
                        `}
                    </div>

                    ${others.length > 1 && html`
                        <button
                            onClick=${closeAllOthers}
                            disabled=${busyId !== null}
                            style=${{
                                width: '100%', marginTop: '16px', padding: '12px', borderRadius: '10px',
                                background: 'var(--danger)', fontWeight: 'bold', opacity: busyId !== null ? 0.5 : 1
                            }}
                        >
                            Cerrar sesión en todos los demás
                        </button>
                    `}
                `}
            </div>
        </div>
    `;
};
