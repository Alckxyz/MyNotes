import React, { useState } from 'react';
import htm from 'htm';
import { LinkItem } from '../LinkItem.js';
import { useDragSort } from '../useDragSort.js';

const html = htm.bind(React.createElement);

export const LinkEditor = ({ content, settings, onUpdateItem, onRemoveItem, onAddItem, onUpdateContent }) => {
    const sort = useDragSort(content, onUpdateContent);

    const moveItem = (id, direction) => {
        const index = content.findIndex(item => item.id === id);
        if (index === -1) return;
        
        const newContent = [...content];
        const newIndex = direction === 'up' ? index - 1 : index + 1;
        
        if (newIndex >= 0 && newIndex < newContent.length) {
            const [removed] = newContent.splice(index, 1);
            newContent.splice(newIndex, 0, removed);
            onUpdateContent(newContent);
        }
    };

    return html`
        <div style=${{ display: 'grid', gap: '12px' }}>
            ${content.map((item, index) => {
                const drag = sort.itemProps(item.id, index);
                return html`
                <div 
                    key=${item.id}
                    ref=${drag.ref}
                    style=${drag.style}
                >
                    <${LinkItem} 
                        item=${item} 
                        settings=${settings}
                        updateItem=${onUpdateItem} 
                        removeItem=${onRemoveItem}
                        onMove=${(dir) => moveItem(item.id, dir)}
                        isFirst=${index === 0}
                        isLast=${index === content.length - 1}
                        onGrab=${sort.handleProps(index).onPointerDown}
                    />
                </div>
            `})}
            <button 
                onClick=${onAddItem}
                style=${{ padding: '16px', border: '2px dashed #333', borderRadius: '12px', color: 'var(--text-secondary)' }}
            >
                + Add Link
            </button>
        </div>
    `;
};