import type { RefObject } from 'react';
import type { ChangeEvent as ReactChangeEvent, KeyboardEvent as ReactKeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Check, Loader2 } from 'lucide-react';

import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { ColorGridPopover } from './ColorGridPopover';

type TagOption = {
  id: string;
  name: string;
  color: string;
};

export function TagAssignmentPopover({
  open,
  position,
  target,
  popoverRef,
  title,
  subtitle,
  tags,
  selection,
  loading,
  error,
  onSelectTag,
  onClearTag,
  newTagName,
  onChangeNewTagName,
  onNewTagKeyDown,
  newTagColor,
  newTagColorButtonRef,
  onToggleNewTagColorPopover,
  onCreateTag,
  isNewTagColorPickerOpen,
  newTagColorPopoverPosition,
  newTagColorPopoverRef,
  onSelectNewTagColor,
}: {
  open: boolean;
  position: { top: number; left: number; width: number } | null;
  target: { employeeId: string; tagTypeId: string } | null;
  popoverRef: RefObject<HTMLDivElement | null>;
  title: string;
  subtitle: string;
  tags: TagOption[];
  selection: string | null;
  loading: boolean;
  error: string | null;
  onSelectTag: (tagId: string) => void;
  onClearTag: () => void;
  newTagName: string;
  onChangeNewTagName: (event: ReactChangeEvent<HTMLInputElement>) => void;
  onNewTagKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => void;
  newTagColor: string;
  newTagColorButtonRef: RefObject<HTMLButtonElement | null>;
  onToggleNewTagColorPopover: () => void;
  onCreateTag: () => void;
  isNewTagColorPickerOpen: boolean;
  newTagColorPopoverPosition: { top: number; left: number } | null;
  newTagColorPopoverRef: RefObject<HTMLDivElement | null>;
  onSelectNewTagColor: (color: string) => void;
}) {
  return (
    <>
      {typeof document !== 'undefined' && open && position && target
        ? createPortal(
            <div
              ref={popoverRef}
              className="fixed z-[350] bg-white border border-gray-200 rounded-lg shadow-xl"
              style={{
                top: position.top,
                left: position.left,
                width: `${position.width}px`,
              }}
              role="dialog"
              aria-modal="true"
              aria-label="Assign tag"
            >
              <div className="flex items-center justify-between px-3 py-2 border-b border-gray-100">
                <div>
                  <p className="text-sm font-semibold text-gray-800">{title}</p>
                  <p className="text-xs text-gray-500">{subtitle}</p>
                </div>
                {loading ? <Loader2 className="w-4 h-4 text-gray-400 animate-spin" /> : null}
              </div>
              <div className="p-3 space-y-3">
                {error ? (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-md px-2 py-1">
                    {error}
                  </div>
                ) : null}

                <div className="space-y-2">
                  <p className="text-[11px] font-semibold text-gray-600 uppercase tracking-wide">
                    Existing tags
                  </p>
                  <div className="max-h-40 overflow-y-auto flex flex-col gap-1 pr-1">
                    {tags.length === 0 ? (
                      <p className="text-xs text-gray-500 px-1 py-0.5">No tags yet.</p>
                    ) : (
                      tags.map(tag => {
                        const isSelected = selection === tag.id;
                        return (
                          <button
                            key={tag.id}
                            type="button"
                            className={`w-full flex items-center justify-between rounded-md border px-2 py-1.5 text-left text-sm transition-colors ${
                              isSelected
                                ? 'border-indigo-500 bg-indigo-50 text-indigo-700'
                                : 'border-gray-200 hover:border-indigo-200 hover:bg-gray-50 text-gray-800'
                            } ${loading ? 'opacity-70 cursor-not-allowed' : ''}`}
                            onClick={() => onSelectTag(tag.id)}
                            disabled={loading}
                          >
                            <span className="flex items-center gap-2">
                              <span
                                className="w-4 h-4 rounded-full border border-gray-200"
                                style={{ backgroundColor: tag.color }}
                                aria-hidden
                              />
                              <span className="truncate">{tag.name}</span>
                            </span>
                            {isSelected ? <Check className="w-4 h-4" /> : null}
                          </button>
                        );
                      })
                    )}
                    <button
                      type="button"
                      className={`mt-2 w-full flex items-center justify-between rounded-md border px-2 py-1.5 text-left text-sm transition-colors ${
                        'border-gray-200 hover:border-indigo-200 hover:bg-gray-50 text-gray-700'
                      } ${loading ? 'opacity-70 cursor-not-allowed' : ''}`}
                      onClick={onClearTag}
                      disabled={loading}
                    >
                      <span className="flex items-center gap-2">
                        <span className="text-lg leading-none">⚪</span>
                        <span className="truncate">Clear</span>
                      </span>
                    </button>
                  </div>
                </div>

                <div className="space-y-2 border-t border-gray-100 pt-2">
                  <p className="text-[11px] font-semibold text-gray-600 uppercase tracking-wide">Add tag</p>
                  <Input
                    value={newTagName}
                    disabled={loading}
                    placeholder="Tag name"
                    onChange={onChangeNewTagName}
                    onKeyDown={onNewTagKeyDown}
                  />
                  <button
                    type="button"
                    ref={newTagColorButtonRef}
                    className={`flex items-center justify-between rounded-md border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:border-indigo-200 transition-colors disabled:opacity-60 disabled:cursor-not-allowed ${
                      loading ? 'opacity-70 cursor-not-allowed' : ''
                    }`}
                    onClick={onToggleNewTagColorPopover}
                    disabled={loading}
                  >
                    <span className="flex items-center gap-2">
                      <span
                        className="w-5 h-5 rounded-full border border-gray-200 shadow-inner"
                        style={{ backgroundColor: newTagColor }}
                      />
                      <span className="text-[11px] font-medium text-gray-600 uppercase tracking-wide">
                        {newTagColor}
                      </span>
                    </span>
                    <span className="text-[10px] text-gray-400">▼</span>
                  </button>
                  <Button className="w-full" size="sm" disabled={loading} onClick={onCreateTag}>
                    {loading ? 'Saving…' : 'Add tag and assign'}
                  </Button>
                </div>
              </div>
            </div>,
            document.body
          )
        : null}

      {typeof document !== 'undefined' && isNewTagColorPickerOpen && newTagColorPopoverPosition
        ? createPortal(
            <div
              style={{
                position: 'fixed',
                inset: 0,
                zIndex: 1200,
                pointerEvents: 'auto',
              }}
            >
              <ColorGridPopover
                isOpen={isNewTagColorPickerOpen}
                position={newTagColorPopoverPosition}
                popoverRef={newTagColorPopoverRef}
                selectedColor={newTagColor}
                onSelect={onSelectNewTagColor}
              />
            </div>,
            document.body
          )
        : null}
    </>
  );
}

