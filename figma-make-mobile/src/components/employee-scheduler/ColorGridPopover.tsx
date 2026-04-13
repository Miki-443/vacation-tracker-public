import type { RefObject } from 'react';

import { statusColorOptions } from './constants';

export function ColorGridPopover({
  isOpen,
  position,
  popoverRef,
  selectedColor,
  onSelect,
}: {
  isOpen: boolean;
  position: { top: number; left: number } | null;
  popoverRef: RefObject<HTMLDivElement | null>;
  selectedColor: string;
  onSelect: (color: string) => void;
}) {
  if (!isOpen || !position) {
    return null;
  }

  return (
    <div
      ref={popoverRef}
      className="absolute w-[240px] rounded-lg border border-gray-200 bg-white p-3 shadow-2xl focus:outline-none pointer-events-auto"
      style={{
        top: position.top,
        left: position.left,
      }}
      role="dialog"
      aria-label="Status color picker"
    >
      <div
        className="grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 52px)',
          gap: '8px',
          justifyContent: 'center',
          width: 'max-content',
        }}
      >
        {statusColorOptions.map(color => {
          const isSelected = selectedColor === color;
          return (
            <button
              key={color}
              type="button"
              className={`rounded-md border transition-shadow focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-indigo-300 ${
                isSelected ? 'ring-2 ring-indigo-500' : 'border-gray-200 hover:border-indigo-200'
              }`}
              style={{
                backgroundColor: color,
                width: '52px',
                height: '52px',
                minWidth: '52px',
                minHeight: '52px',
                aspectRatio: '1 / 1',
              }}
              onClick={() => onSelect(color)}
            />
          );
        })}
      </div>
    </div>
  );
}

