import React, { useRef, useState, useEffect } from 'react';

// Arrastrar para reordenar que funciona con el dedo (celular) y con el mouse (PC).
//
// Uso:
//   const sort = useDragSort(items, onReorder);
//   <div ...${sort.itemProps(item.id, index)}>      -> cada fila
//     <div ...${sort.handleProps(index)}>≡</div>   -> el icono de las tres líneas
//
// Mientras arrastras, la fila sigue al dedo y las demás se apartan.
// Si llegas al borde de arriba o de abajo, la lista se desplaza sola.

const EDGE = 70;      // px cerca del borde donde empieza el auto-desplazamiento
const MAX_SPEED = 14; // px por cuadro

export const useDragSort = (items, onReorder, getId = (it) => it.id) => {
    const nodes = useRef(new Map());
    const drag = useRef(null);
    const latest = useRef({ items, onReorder });
    latest.current = { items, onReorder };
    const [state, setState] = useState(null); // { id, from, to, dy, slot }

    const scrollOffset = (d) => (d.scroller ? d.scroller.scrollTop - d.startScroll : 0);

    const update = () => {
        const d = drag.current;
        if (!d) return;
        const dy = d.lastY - d.startY + scrollOffset(d);
        const r = d.rects;
        const center = r[d.from].top + r[d.from].height / 2 + dy;
        let to = d.from;
        for (let i = d.from + 1; i < r.length; i++) {
            if (center > r[i].top + r[i].height / 2) to = i;
        }
        for (let i = d.from - 1; i >= 0; i--) {
            if (center < r[i].top + r[i].height / 2) to = i;
        }
        d.to = to;
        setState({ id: d.id, from: d.from, to, dy, slot: d.slot });
    };

    const tick = () => {
        const d = drag.current;
        if (!d) return;
        if (d.scroller) {
            const box = d.scroller.getBoundingClientRect();
            let speed = 0;
            if (d.lastY < box.top + EDGE) speed = -MAX_SPEED * (1 - Math.max(0, d.lastY - box.top) / EDGE);
            else if (d.lastY > box.bottom - EDGE) speed = MAX_SPEED * (1 - Math.max(0, box.bottom - d.lastY) / EDGE);
            if (speed) {
                d.scroller.scrollTop += speed;
                update();
            }
        }
        d.raf = requestAnimationFrame(tick);
    };

    const onMove = (e) => {
        if (!drag.current) return;
        e.preventDefault();
        drag.current.lastY = e.clientY;
        update();
    };

    const finish = () => {
        const d = drag.current;
        if (!d) return;
        cancelAnimationFrame(d.raf);
        window.removeEventListener('pointermove', d.onMove);
        window.removeEventListener('pointerup', d.onEnd);
        window.removeEventListener('pointercancel', d.onEnd);
        document.body.style.userSelect = '';
        drag.current = null;
        setState(null);
        if (d.to !== d.from) {
            const next = [...latest.current.items];
            const [moved] = next.splice(d.from, 1);
            next.splice(d.to, 0, moved);
            latest.current.onReorder(next);
        }
    };

    useEffect(() => () => finish(), []); // limpiar si el componente desaparece

    const start = (e, index) => {
        if (e.button !== undefined && e.button !== 0) return;
        e.preventDefault();
        e.stopPropagation();
        const list = latest.current.items;
        const rects = list.map(it => nodes.current.get(getId(it))?.getBoundingClientRect());
        if (rects.some(r => !r)) return;
        const gap = rects.length > 1 ? Math.max(0, rects[1].top - rects[0].bottom) : 0;
        const el = nodes.current.get(getId(list[index]));
        const scroller = el.closest('.scroll-container');
        drag.current = {
            id: getId(list[index]),
            from: index,
            to: index,
            startY: e.clientY,
            lastY: e.clientY,
            scroller,
            startScroll: scroller ? scroller.scrollTop : 0,
            rects,
            slot: rects[index].height + gap,
            raf: null,
            onMove,
            onEnd: finish
        };
        document.body.style.userSelect = 'none';
        window.addEventListener('pointermove', onMove, { passive: false });
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', finish);
        drag.current.raf = requestAnimationFrame(tick);
        update();
    };

    const itemProps = (id, index) => {
        const ref = (el) => { if (el) nodes.current.set(id, el); else nodes.current.delete(id); };
        if (!state) return { ref };
        if (id === state.id) {
            return {
                ref,
                style: {
                    transform: `translateY(${state.dy}px) scale(1.02)`,
                    zIndex: 50,
                    position: 'relative',
                    transition: 'none',
                    boxShadow: '0 10px 30px rgba(0,0,0,0.6)',
                    opacity: 0.95
                }
            };
        }
        let shift = 0;
        if (state.from < state.to && index > state.from && index <= state.to) shift = -state.slot;
        if (state.to < state.from && index >= state.to && index < state.from) shift = state.slot;
        return {
            ref,
            style: { transform: shift ? `translateY(${shift}px)` : 'none', transition: 'transform 0.15s ease' }
        };
    };

    const handleProps = (index) => ({
        onPointerDown: (e) => start(e, index),
        onClick: (e) => e.stopPropagation(),
        style: { touchAction: 'none', cursor: state ? 'grabbing' : 'grab' }
    });

    return { itemProps, handleProps, start, draggingId: state ? state.id : null };
};
