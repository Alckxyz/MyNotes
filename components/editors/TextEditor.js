import React, { useRef, useEffect } from 'react';
import htm from 'htm';
import { Toolbar } from './text/Toolbar.js';

const html = htm.bind(React.createElement);

// ---- Texto copiable ----
// Un recuadro dentro de la nota que guarda un texto.
//  - Un toque / clic: copia el texto.
//  - Mantener presionado: editar el texto (Enter o tocar fuera para terminar).
// Funciona igual que el campo del link en "Link Collection".

const LONG_PRESS_MS = 600;
const CHIP_CLASS = 'copy-chip';

const escapeHtml = (s) => s
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const copyToClipboard = async (text) => {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (e) {
        // Plan B para navegadores que no permiten el portapapeles moderno
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
    }
};

// ---- Posición del cursor (como número de caracteres desde el inicio) ----
const getCaretOffset = (ed) => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !ed.contains(sel.anchorNode)) return null;
    const range = sel.getRangeAt(0).cloneRange();
    range.selectNodeContents(ed);
    range.setEnd(sel.anchorNode, sel.anchorOffset);
    return range.toString().length;
};

const setCaretOffset = (ed, offset) => {
    const sel = window.getSelection();
    const range = document.createRange();
    let remaining = offset ?? Infinity;
    const walker = document.createTreeWalker(ed, NodeFilter.SHOW_TEXT);
    let node, placed = false;
    while ((node = walker.nextNode())) {
        // no poner el cursor dentro de un recuadro copiable
        if (node.parentElement?.closest('.' + CHIP_CLASS)) {
            remaining -= node.length;
            continue;
        }
        if (remaining <= node.length) {
            range.setStart(node, Math.max(0, remaining));
            placed = true;
            break;
        }
        remaining -= node.length;
    }
    if (!placed) {
        range.selectNodeContents(ed);
        range.collapse(false); // al final
    }
    range.collapse(true);
    sel.removeAllRanges();
    sel.addRange(range);
};

const HISTORY_LIMIT = 100;
const TYPING_PAUSE_MS = 700; // lo escrito sin pausa se deshace de una sola vez

export const TextEditor = ({ content, onChange, undoRef, onHistoryChange }) => {
    const editorRef = useRef(null);
    const press = useRef(null); // { chip, timer, x, y, long }
    const editing = useRef(null); // recuadro que se está editando

    // ---- Historial para Deshacer / Rehacer ----
    // saved: último estado guardado; undoStack / redoStack: estados anteriores / deshechos
    const hist = useRef({ saved: null, undoStack: [], redoStack: [], timer: null });

    const snapshot = () => {
        const ed = editorRef.current;
        return { html: ed.innerHTML, caret: getCaretOffset(ed) };
    };

    const notifyHistory = () => {
        const ed = editorRef.current;
        const h = hist.current;
        if (!ed || !h.saved || !onHistoryChange) return;
        onHistoryChange({
            canUndo: h.undoStack.length > 0 || ed.innerHTML !== h.saved.html,
            canRedo: h.redoStack.length > 0
        });
    };

    // Guarda el estado actual en el historial (si cambió)
    const commitHistory = () => {
        const ed = editorRef.current;
        const h = hist.current;
        clearTimeout(h.timer);
        h.timer = null;
        if (!ed || !h.saved) return;
        if (ed.innerHTML === h.saved.html) return;
        h.undoStack.push(h.saved);
        if (h.undoStack.length > HISTORY_LIMIT) h.undoStack.shift();
        h.redoStack = [];
        h.saved = snapshot();
        notifyHistory();
    };

    // Deja los recuadros en estado normal tras restaurar un estado
    const normalizeChips = () => {
        editing.current = null;
        editorRef.current.querySelectorAll('.' + CHIP_CLASS).forEach(chip => {
            chip.setAttribute('contenteditable', 'false');
            chip.classList.remove('editing', 'copied');
        });
    };

    const restore = (state) => {
        const ed = editorRef.current;
        const hadFocus = ed.contains(document.activeElement) || document.activeElement === ed;
        ed.innerHTML = state.html;
        normalizeChips();
        // Solo mover el cursor si se estaba escribiendo (así en el celular no se abre el teclado)
        if (hadFocus) {
            ed.focus();
            setCaretOffset(ed, state.caret);
        }
        onChange(ed.innerHTML);
    };

    const undo = () => {
        const h = hist.current;
        if (!editorRef.current || !h.saved) return;
        commitHistory(); // incluye lo último que se escribió
        if (h.undoStack.length === 0) return;
        h.redoStack.push(h.saved);
        h.saved = h.undoStack.pop();
        restore(h.saved);
        notifyHistory();
    };

    const redo = () => {
        const h = hist.current;
        if (!editorRef.current || !h.saved) return;
        commitHistory();
        if (h.redoStack.length === 0) return;
        h.undoStack.push(h.saved);
        h.saved = h.redoStack.pop();
        restore(h.saved);
        notifyHistory();
    };

    // Siempre las funciones más recientes (para los eventos del navegador y la barra de arriba)
    const actions = useRef({});
    actions.current = { undo, redo };
    if (undoRef) undoRef.current = actions.current;

    const handleInput = () => {
        if (!editorRef.current) return;
        onChange(editorRef.current.innerHTML);
        // Espera a que se deje de escribir un momento para guardar en el historial
        const h = hist.current;
        clearTimeout(h.timer);
        h.timer = setTimeout(commitHistory, TYPING_PAUSE_MS);
        notifyHistory();
    };

    // Bloque (párrafo, subtítulo...) donde está el cursor
    const currentBlock = () => {
        const ed = editorRef.current;
        const sel = window.getSelection();
        let node = sel && sel.rangeCount ? sel.anchorNode : null;
        while (node && node !== ed) {
            if (node.nodeType === 1 && /^(P|H3|DIV|LI)$/.test(node.tagName)) return node;
            node = node.parentNode;
        }
        return null;
    };

    // El subtítulo solo vale para su línea: al pulsar Enter, la línea nueva es párrafo.
    // (Se usa el evento "input" porque en el teclado del celular es más fiable que "keydown").
    const fixLineAfterEnter = (e) => {
        if (e.nativeEvent?.inputType !== 'insertParagraph') return;
        const block = currentBlock();
        if (!block || block.tagName !== 'H3') return;
        const isEmpty = (el) => el.textContent.replace(/\u200b/g, '').trim() === '';
        if (isEmpty(block)) {
            // Enter al final del subtítulo: la línea nueva pasa a ser párrafo
            document.execCommand('formatBlock', false, 'p');
        } else {
            // Enter al principio del subtítulo: la línea vacía que queda arriba pasa a párrafo
            const prev = block.previousElementSibling;
            if (prev && prev.tagName === 'H3' && isEmpty(prev)) {
                const p = document.createElement('p');
                p.innerHTML = '<br>';
                prev.replaceWith(p);
            }
        }
    };

    // Carga inicial del contenido
    useEffect(() => {
        const ed = editorRef.current;
        if (!ed) return;
        try { document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) {}
        if (typeof content === 'string' && content && !ed.innerHTML) {
            ed.innerHTML = content;
        }
        // Dejar todos los recuadros en estado normal (por si se guardaron a medio editar)
        ed.querySelectorAll('.' + CHIP_CLASS).forEach(chip => {
            chip.setAttribute('contenteditable', 'false');
            chip.classList.remove('editing', 'copied');
        });
        // Recuadros de la versión anterior que solo decían [CLICK_TO_COPY]
        ed.querySelectorAll('span').forEach(span => {
            if (!span.classList.contains(CHIP_CLASS) && span.textContent.trim() === '[CLICK_TO_COPY]') {
                span.className = CHIP_CLASS;
                span.removeAttribute('style');
                span.setAttribute('contenteditable', 'false');
                span.textContent = '';
            }
        });

        // Punto de partida del historial
        hist.current.saved = { html: ed.innerHTML, caret: null };
        notifyHistory();

        // Deshacer/Rehacer desde el menú del navegador o el teclado del celular
        const onBeforeInput = (e) => {
            if (e.inputType === 'historyUndo') { e.preventDefault(); actions.current.undo(); }
            else if (e.inputType === 'historyRedo') { e.preventDefault(); actions.current.redo(); }
        };
        ed.addEventListener('beforeinput', onBeforeInput);
        return () => {
            ed.removeEventListener('beforeinput', onBeforeInput);
            clearTimeout(hist.current.timer);
        };
    }, []);

    // ---- Editar un recuadro ----

    const finishEdit = (placeCaretAfter = false) => {
        const chip = editing.current;
        if (!chip) return;
        editing.current = null;
        chip.classList.remove('editing');
        chip.setAttribute('contenteditable', 'false');
        const text = chip.textContent.replace(/\s+/g, ' ').trim();
        if (!text) {
            chip.remove(); // recuadro vacío: se elimina
        } else {
            chip.textContent = text; // quita cualquier formato pegado dentro
            if (placeCaretAfter) {
                // deja el cursor justo después del recuadro para seguir escribiendo
                const range = document.createRange();
                range.setStartAfter(chip);
                range.collapse(true);
                const sel = window.getSelection();
                sel.removeAllRanges();
                sel.addRange(range);
            }
        }
        handleInput();
        commitHistory(); // editar un recuadro cuenta como un solo paso
    };

    const startEdit = (chip) => {
        if (editing.current && editing.current !== chip) finishEdit();
        editing.current = chip;
        chip.classList.remove('copied');
        chip.classList.add('editing');
        chip.setAttribute('contenteditable', 'true');
        chip.focus();
        // Seleccionar todo el texto del recuadro para reemplazarlo fácilmente
        const range = document.createRange();
        range.selectNodeContents(chip);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
    };

    // Enter o Escape terminan la edición (sin partir el recuadro en dos)
    const handleKeyDown = (e) => {
        // Ctrl+Z deshace, Ctrl+Y o Ctrl+Shift+Z rehace (Cmd en Mac)
        if ((e.ctrlKey || e.metaKey) && !e.altKey) {
            const k = e.key.toLowerCase();
            if (k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
            if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); redo(); return; }
        }
        if (editing.current && (e.key === 'Enter' || e.key === 'Escape')) {
            e.preventDefault();
            finishEdit(true);
        }
    };

    // ---- Toques sobre los recuadros ----

    const chipFrom = (e) => {
        const chip = e.target.closest?.('.' + CHIP_CLASS);
        return chip && editorRef.current?.contains(chip) ? chip : null;
    };

    const cancelPress = () => {
        if (press.current?.timer) clearTimeout(press.current.timer);
    };

    const handlePointerDown = (e) => {
        // Tocar fuera del recuadro que se edita termina la edición
        if (editing.current && !editing.current.contains(e.target)) finishEdit();
        const chip = chipFrom(e);
        if (!chip || chip.classList.contains('editing')) return;
        cancelPress();
        press.current = {
            chip, x: e.clientX, y: e.clientY, long: false,
            timer: setTimeout(() => {
                press.current.long = true;
                if (navigator.vibrate) navigator.vibrate(20);
                startEdit(chip);
            }, LONG_PRESS_MS)
        };
    };

    const handlePointerMove = (e) => {
        const p = press.current;
        if (!p || p.long) return;
        // Si el dedo se mueve (está desplazando la página), no es una pulsación larga
        if (Math.abs(e.clientX - p.x) > 10 || Math.abs(e.clientY - p.y) > 10) cancelPress();
    };

    const handleClick = async (e) => {
        const chip = chipFrom(e);
        if (!chip || chip.classList.contains('editing')) return;
        e.preventDefault();
        if (press.current?.chip === chip && press.current.long) return; // fue pulsación larga
        const text = chip.textContent.trim();
        if (!text) return startEdit(chip); // vacío: abrir para escribir
        if (await copyToClipboard(text)) {
            chip.classList.remove('copied');
            void chip.offsetWidth; // reinicia la animación si se toca varias veces
            chip.classList.add('copied');
            setTimeout(() => chip.classList.remove('copied'), 900);
        }
    };

    const handleContextMenu = (e) => {
        if (chipFrom(e)) e.preventDefault(); // evita el menú del celular al mantener presionado
    };

    // ---- Botones de la barra ----

    const insertChip = () => {
        const ed = editorRef.current;
        const sel = window.getSelection();
        const selected = sel && sel.rangeCount && ed.contains(sel.anchorNode) ? sel.toString().trim() : '';
        const marker = 'chip-' + Date.now();
        // Si hay texto seleccionado, se convierte en recuadro; si no, se crea uno vacío
        document.execCommand(
            'insertHTML', false,
            `<span class="${CHIP_CLASS}" contenteditable="false" data-new="${marker}">${escapeHtml(selected)}</span>&nbsp;`
        );
        const chip = ed.querySelector(`[data-new="${marker}"]`);
        if (chip) {
            chip.removeAttribute('data-new');
            if (!selected) startEdit(chip);
        }
        handleInput();
    };

    const handleAction = (action) => {
        editorRef.current?.focus();
        commitHistory(); // lo escrito antes del botón queda como un paso aparte
        switch (action) {
            case 'subtitle':
                document.execCommand('formatBlock', false, 'h3');
                break;
            case 'text':
                document.execCommand('formatBlock', false, 'p');
                break;
            case 'bullet':
                document.execCommand('insertUnorderedList', false, null);
                break;
            case 'number':
                document.execCommand('insertOrderedList', false, null);
                break;
            case 'todo':
                document.execCommand('insertHTML', false, '☐ ');
                break;
            case 'copyable':
                insertChip();
                if (!editing.current) commitHistory();
                return;
        }
        handleInput();
        commitHistory(); // cada botón de la barra se deshace de una vez
    };

    return html`
        <div style=${{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: '300px' }}>
            <${Toolbar} onAction=${handleAction} />

            <div
                ref=${editorRef}
                contentEditable="true"
                onInput=${(e) => { fixLineAfterEnter(e); handleInput(); }}
                onKeyDown=${handleKeyDown}
                onBlur=${() => finishEdit()}
                onPointerDown=${handlePointerDown}
                onPointerMove=${handlePointerMove}
                onPointerUp=${cancelPress}
                onPointerCancel=${cancelPress}
                onClick=${handleClick}
                onContextMenu=${handleContextMenu}
                style=${{
                    flex: 1,
                    padding: '8px 0',
                    outline: 'none',
                    fontSize: '16px',
                    lineHeight: '1.6',
                    color: 'var(--text-secondary)',
                    minHeight: '200px',
                    cursor: 'text'
                }}
                data-placeholder="Start typing..."
            ></div>

            <style>${`
                [contenteditable=true]:empty:before {
                    content: attr(data-placeholder);
                    color: #555;
                    cursor: text;
                }
                [contenteditable=true] h3 {
                    color: var(--text-primary);
                    font-size: 22px;
                    margin: 16px 0 8px 0;
                }
                [contenteditable=true] p {
                    margin-bottom: 12px;
                }
                [contenteditable=true] ul, [contenteditable=true] ol {
                    padding-left: 24px;
                    margin-bottom: 12px;
                    color: var(--accent);
                }
                [contenteditable=true] li {
                    margin-bottom: 4px;
                }

                /* Recuadro de texto copiable */
                .copy-chip {
                    position: relative;
                    display: inline-block;
                    min-width: 60px;
                    padding: 2px 10px 2px 28px;
                    margin: 2px;
                    border-radius: 8px;
                    background-color: rgba(59, 130, 246, 0.12);
                    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%233b82f6' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Crect x='9' y='9' width='13' height='13' rx='2'/%3E%3Cpath d='M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'/%3E%3C/svg%3E");
                    background-repeat: no-repeat;
                    background-position: 9px center;
                    border: 1px solid rgba(59, 130, 246, 0.4);
                    color: var(--accent);
                    font-weight: 600;
                    cursor: pointer;
                    user-select: none;
                    -webkit-user-select: none;
                    -webkit-touch-callout: none;
                    word-break: break-word;
                    transition: background-color 0.2s, border-color 0.2s, color 0.2s;
                }
                .copy-chip:empty::before,
                [contenteditable=true].copy-chip:empty::before {
                    content: 'Escribe aquí...';
                    color: rgba(59, 130, 246, 0.5);
                    font-weight: 400;
                }
                .copy-chip.editing {
                    cursor: text;
                    user-select: text;
                    -webkit-user-select: text;
                    outline: 2px solid var(--accent);
                    background-color: rgba(59, 130, 246, 0.2);
                }
                .copy-chip.copied {
                    background-color: rgba(16, 185, 129, 0.15);
                    border-color: var(--success);
                    color: var(--success);
                }
                .copy-chip.copied::after {
                    content: '¡Copiado!';
                    position: absolute;
                    left: 50%;
                    top: -26px;
                    transform: translateX(-50%);
                    background: var(--success);
                    color: white;
                    font-size: 11px;
                    font-weight: bold;
                    padding: 2px 6px;
                    border-radius: 4px;
                    white-space: nowrap;
                    pointer-events: none;
                    animation: chipCopied 0.9s ease forwards;
                }
                @keyframes chipCopied {
                    0% { opacity: 0; transform: translate(-50%, 4px); }
                    20% { opacity: 1; transform: translate(-50%, 0); }
                    80% { opacity: 1; transform: translate(-50%, 0); }
                    100% { opacity: 0; transform: translate(-50%, -4px); }
                }
            `}</style>
        </div>
    `;
};
