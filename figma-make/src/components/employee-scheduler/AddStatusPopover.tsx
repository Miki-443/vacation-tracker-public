import type { RefObject } from 'react';
import type { ChangeEvent as ReactChangeEvent } from 'react';
import { createPortal } from 'react-dom';
import { Plus } from 'lucide-react';

import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { ColorGridPopover } from './ColorGridPopover';
import { EmojiGridPopover } from './EmojiGridPopover';

export function AddStatusPopover({
  buttonRef,
  isOpen,
  position,
  onOpen,
  onClose,
  statusName,
  onChangeStatusName,
  statusColor,
  statusEmoji,
  isSaving,
  error,
  onApply,
  colorPickerButtonRef,
  emojiPickerButtonRef,
  isColorPickerOpen,
  isEmojiPickerOpen,
  onToggleColorPopover,
  onToggleEmojiPopover,
  colorPopoverPosition,
  emojiPopoverPosition,
  colorPopoverRef,
  emojiPopoverRef,
  onSelectColor,
  onSelectEmoji,
  emojiOptions,
}: {
  buttonRef: RefObject<HTMLButtonElement | null>;
  isOpen: boolean;
  position: { top: number; left: number; width: number } | null;
  onOpen: () => void;
  onClose: () => void;
  statusName: string;
  onChangeStatusName: (event: ReactChangeEvent<HTMLInputElement>) => void;
  statusColor: string;
  statusEmoji: string;
  isSaving: boolean;
  error: string | null;
  onApply: () => void;
  colorPickerButtonRef: RefObject<HTMLButtonElement | null>;
  emojiPickerButtonRef: RefObject<HTMLButtonElement | null>;
  isColorPickerOpen: boolean;
  isEmojiPickerOpen: boolean;
  onToggleColorPopover: () => void;
  onToggleEmojiPopover: () => void;
  colorPopoverPosition: { top: number; left: number } | null;
  emojiPopoverPosition: { top: number; left: number } | null;
  colorPopoverRef: RefObject<HTMLDivElement | null>;
  emojiPopoverRef: RefObject<HTMLDivElement | null>;
  onSelectColor: (color: string) => void;
  onSelectEmoji: (emoji: string) => void;
  emojiOptions: string[];
}) {
  return (
    <div className="relative">
      <Button
        ref={buttonRef}
        size="sm"
        variant={isOpen ? 'default' : 'outline'}
        className="h-8 bg-gray-100 hover:bg-gray-200 relative z-[121]"
        onClick={() => (isOpen ? onClose() : onOpen())}
      >
        <Plus className="w-3 h-3 mr-1" />
        Add Status
      </Button>

      {isOpen
        ? position && typeof document !== 'undefined'
          ? createPortal(
              <>
                <div className="fixed inset-0 z-[110]" onClick={onClose} aria-hidden="true" />
                <div
                  className="fixed z-[120]"
                  style={{
                    top: position.top,
                    left: position.left,
                    width: position.width,
                  }}
                >
                  <div className="rounded-lg border border-gray-200 bg-white shadow-2xl p-4 relative overflow-visible">
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs font-medium text-gray-600">
                          <span>Status name</span>
                          <span className="text-[10px] text-gray-400">Required</span>
                        </div>
                        <Input
                          value={statusName}
                          onChange={onChangeStatusName}
                          placeholder="e.g. Onsite client"
                          className="h-8"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1 relative">
                          <div className="flex items-center justify-between text-xs font-medium text-gray-600">
                            <span>Color</span>
                            <span className="text-[10px] text-gray-400">Pick one</span>
                          </div>
                          <button
                            type="button"
                            ref={colorPickerButtonRef}
                            className="w-full h-9 rounded-md border border-gray-200 bg-white px-2 flex items-center justify-between text-sm text-gray-700 hover:border-indigo-300 focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-indigo-300"
                            aria-expanded={isColorPickerOpen}
                            onClick={onToggleColorPopover}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className="h-5 w-5 rounded-md border border-gray-200 shadow-inner"
                                style={{ backgroundColor: statusColor }}
                              />
                              <span className="text-[11px] font-medium text-gray-600 uppercase tracking-wide">
                                {statusColor}
                              </span>
                            </span>
                            <span className="text-[10px] text-gray-400">▼</span>
                          </button>
                        </div>

                        <div className="space-y-1 relative">
                          <div className="flex items-center justify-between text-xs font-medium text-gray-600">
                            <span>Emoji</span>
                            <span className="text-[10px] text-gray-400">Pick one</span>
                          </div>
                          <button
                            type="button"
                            ref={emojiPickerButtonRef}
                            className="w-full h-9 rounded-md border border-gray-200 bg-white px-2 flex items-center justify-between text-sm text-gray-700 hover:border-indigo-300 focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-indigo-300"
                            aria-expanded={isEmojiPickerOpen}
                            onClick={onToggleEmojiPopover}
                          >
                            <span className="flex items-center gap-2">
                              <span className="h-6 w-6 rounded-md bg-gray-50 border border-gray-200 flex items-center justify-center text-base">
                                {statusEmoji}
                              </span>
                              <span className="text-[11px] font-medium text-gray-600 uppercase tracking-wide">
                                Emoji
                              </span>
                            </span>
                            <span className="text-[10px] text-gray-400">▼</span>
                          </button>
                        </div>
                      </div>

                      {error ? (
                        <div className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-md px-2 py-1">
                          {error}
                        </div>
                      ) : null}

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
                        <Button size="sm" variant="ghost" className="h-8" onClick={onClose}>
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          className="h-8"
                          disabled={isSaving || !statusName.trim() || !statusColor || !statusEmoji}
                          onClick={onApply}
                        >
                          {isSaving ? 'Saving…' : 'Apply'}
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>

                <ColorGridPopover
                  isOpen={isColorPickerOpen}
                  position={colorPopoverPosition}
                  popoverRef={colorPopoverRef}
                  selectedColor={statusColor}
                  onSelect={onSelectColor}
                />

                <EmojiGridPopover
                  isOpen={isEmojiPickerOpen}
                  position={emojiPopoverPosition}
                  popoverRef={emojiPopoverRef}
                  selectedEmoji={statusEmoji}
                  emojiOptions={emojiOptions}
                  onSelect={onSelectEmoji}
                />
              </>,
              document.body
            )
          : null
        : null}
    </div>
  );
}

