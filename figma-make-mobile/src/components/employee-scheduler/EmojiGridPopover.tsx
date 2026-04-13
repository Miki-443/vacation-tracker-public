import type { RefObject } from 'react';

export function EmojiGridPopover({
  isOpen,
  position,
  popoverRef,
  selectedEmoji,
  onSelect,
  emojiOptions,
}: {
  isOpen: boolean;
  position: { top: number; left: number } | null;
  popoverRef: RefObject<HTMLDivElement | null>;
  selectedEmoji: string;
  onSelect: (emoji: string) => void;
  emojiOptions: string[];
}) {
  if (!isOpen || !position) {
    return null;
  }

  return (
    <div
      ref={popoverRef}
      className="absolute w-[280px] rounded-lg border border-gray-200 bg-white p-3 shadow-2xl focus:outline-none pointer-events-auto"
      style={{
        top: position.top,
        left: position.left,
      }}
      role="dialog"
      aria-label="Status emoji picker"
    >
      <div
        className="grid"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(6, 48px)',
          gap: '6px',
          justifyContent: 'center',
          width: 'max-content',
        }}
      >
        {emojiOptions.map(emoji => {
          const isSelected = selectedEmoji === emoji;
          return (
            <button
              key={emoji}
              type="button"
              className={`text-lg leading-none rounded-md border flex items-center justify-center transition-colors ${
                isSelected
                  ? 'border-indigo-500 bg-indigo-50'
                  : 'border-gray-200 bg-white hover:bg-gray-50 hover:border-indigo-200'
              }`}
              style={{
                width: '48px',
                height: '48px',
                minWidth: '48px',
                minHeight: '48px',
                aspectRatio: '1 / 1',
              }}
              onClick={() => onSelect(emoji)}
            >
              {emoji}
            </button>
          );
        })}
      </div>
    </div>
  );
}

