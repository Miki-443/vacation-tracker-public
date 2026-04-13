import {
  type Dispatch,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
  type SetStateAction,
} from 'react';
import { createPortal } from 'react-dom';
import { Eye, EyeOff } from 'lucide-react';

import type {
  BootstrapStatus,
  BootstrapTag,
  BootstrapTagType,
} from '../../../../hooks/useBootstrapTenant';

import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { ColorGridPopover } from './ColorGridPopover';
import { EmojiGridPopover } from './EmojiGridPopover';
import { POPOVER_Z, statusColorOptions } from './constants';
import { editModalStyles } from './editModalStyles';

type TagColorPickerState = {
  targetId: string;
  position: { top: number; left: number };
} | null;

type TagDrafts = Record<string, { name: string; color: string }>;

type SchedulerEditStatusesModalProps = {
  open: boolean;
  onDismiss: () => void;
  statuses: BootstrapStatus[];
  selectedEditStatusId: string | null;
  onSelectEditStatus: (statusId: string) => void;
  selectedEditStatus: BootstrapStatus | null;
  editStatusName: string;
  setEditStatusName: Dispatch<SetStateAction<string>>;
  editColorPickerButtonRef: RefObject<HTMLButtonElement | null>;
  isEditColorPickerOpen: boolean;
  onToggleEditColorPopover: () => void;
  editStatusColor: string;
  editEmojiPickerButtonRef: RefObject<HTMLButtonElement | null>;
  isEditEmojiPickerOpen: boolean;
  onToggleEditEmojiPopover: () => void;
  editStatusEmoji: string;
  editStatusFormError: string | null;
  isSavingEditStatus: boolean;
  onDeleteEditStatus: () => Promise<void>;
  onHideOrUnhideStatus: () => void;
  editStatusDeletedAt: string | null;
  isEditStatusDirty: boolean;
  onCancelEditStatus: () => void;
  onApplyEditStatus: () => Promise<void>;
  tagTypes: BootstrapTagType[];
  selectedTagTypeId: string | null;
  onSelectTagType: (tagTypeId: string) => void;
  isAddingTagType: boolean;
  newTagTypeName: string;
  setNewTagTypeName: Dispatch<SetStateAction<string>>;
  onTagTypeKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => void;
  onAddTagType: () => Promise<void>;
  isSavingTagType: boolean;
  setIsAddingTagType: Dispatch<SetStateAction<boolean>>;
  setTagTypeFormError: Dispatch<SetStateAction<string | null>>;
  tagTypeFormError: string | null;
  selectedTagType: BootstrapTagType | null;
  onDeleteTagType: () => Promise<void>;
  isRenamingTagType: boolean;
  editTagTypeName: string;
  setEditTagTypeName: Dispatch<SetStateAction<string>>;
  onApplyRenameTagType: () => Promise<void>;
  onCancelRenameTagType: () => void;
  setIsRenamingTagType: Dispatch<SetStateAction<boolean>>;
  activeTagTypeTags: BootstrapTag[];
  tagDrafts: TagDrafts;
  setTagDrafts: Dispatch<SetStateAction<TagDrafts>>;
  tagSavingId: string | null;
  tagDeletingId: string | null;
  onTagKeyDown: (
    event: ReactKeyboardEvent<HTMLInputElement>,
    onApply: () => void,
  ) => void;
  onApplyTagEdit: (tagId: string) => Promise<void>;
  onCancelTagEdit: (tagId: string) => void;
  onDeleteTag: (tagId: string) => Promise<void>;
  openTagColorPicker: (targetId: string, anchor: HTMLElement) => void;
  newTagRowName: string;
  setNewTagRowName: Dispatch<SetStateAction<string>>;
  newTagRowColor: string;
  tagFormError: string | null;
  onCreateTagRow: () => Promise<void>;
  tagColorPicker: TagColorPickerState;
  editColorPopoverPosition: { top: number; left: number } | null;
  editColorPopoverRef: RefObject<HTMLDivElement | null>;
  setEditStatusColor: Dispatch<SetStateAction<string>>;
  closeEditColorPopover: () => void;
  tagColorPopoverRef: RefObject<HTMLDivElement | null>;
  closeTagColorPicker: () => void;
  setNewTagRowColor: Dispatch<SetStateAction<string>>;
  editEmojiPopoverPosition: { top: number; left: number } | null;
  editEmojiPopoverRef: RefObject<HTMLDivElement | null>;
  selectedEmojiOptions: string[];
  setEditStatusEmoji: Dispatch<SetStateAction<string>>;
  closeEditEmojiPopover: () => void;
};

export function SchedulerEditStatusesModal({
  open,
  onDismiss,
  statuses,
  selectedEditStatusId,
  onSelectEditStatus,
  selectedEditStatus,
  editStatusName,
  setEditStatusName,
  editColorPickerButtonRef,
  isEditColorPickerOpen,
  onToggleEditColorPopover,
  editStatusColor,
  editEmojiPickerButtonRef,
  isEditEmojiPickerOpen,
  onToggleEditEmojiPopover,
  editStatusEmoji,
  editStatusFormError,
  isSavingEditStatus,
  onDeleteEditStatus,
  onHideOrUnhideStatus,
  editStatusDeletedAt,
  isEditStatusDirty,
  onCancelEditStatus,
  onApplyEditStatus,
  tagTypes,
  selectedTagTypeId,
  onSelectTagType,
  isAddingTagType,
  newTagTypeName,
  setNewTagTypeName,
  onTagTypeKeyDown,
  onAddTagType,
  isSavingTagType,
  setIsAddingTagType,
  setTagTypeFormError,
  tagTypeFormError,
  selectedTagType,
  onDeleteTagType,
  isRenamingTagType,
  editTagTypeName,
  setEditTagTypeName,
  onApplyRenameTagType,
  onCancelRenameTagType,
  setIsRenamingTagType,
  activeTagTypeTags,
  tagDrafts,
  setTagDrafts,
  tagSavingId,
  tagDeletingId,
  onTagKeyDown,
  onApplyTagEdit,
  onCancelTagEdit,
  onDeleteTag,
  openTagColorPicker,
  newTagRowName,
  setNewTagRowName,
  newTagRowColor,
  tagFormError,
  onCreateTagRow,
  tagColorPicker,
  editColorPopoverPosition,
  editColorPopoverRef,
  setEditStatusColor,
  closeEditColorPopover,
  tagColorPopoverRef,
  closeTagColorPicker,
  setNewTagRowColor,
  editEmojiPopoverPosition,
  editEmojiPopoverRef,
  selectedEmojiOptions,
  setEditStatusEmoji,
  closeEditEmojiPopover,
}: SchedulerEditStatusesModalProps) {
  if (!open || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <>
      <div style={editModalStyles.backdrop} onClick={onDismiss} />
      <div
        style={editModalStyles.container}
        role="dialog"
        aria-modal="true"
        aria-label="Edit tags and statuses"
      >
        <div style={editModalStyles.header}>
          <h3 style={editModalStyles.headerTitle}>Edit tags and statuses</h3>
          <Button
            size="icon"
            variant="ghost"
            className="h-8 w-8"
            onClick={onDismiss}
            aria-label="Close edit statuses"
          >
            <span aria-hidden>x</span>
          </Button>
        </div>
        <div style={editModalStyles.body}>
          <section style={editModalStyles.sectionCard}>
            <div style={editModalStyles.sectionHeaderRow}>
              <h4 style={editModalStyles.sectionTitle}>Statuses</h4>
              <span style={editModalStyles.sectionNote}>
                Hidden statuses remain visible in calendar and edit view, but not in palette/reports.
              </span>
            </div>
            <div style={editModalStyles.divider} />
            <div style={editModalStyles.statusGrid}>
              {statuses.map(status => {
                const isHidden = Boolean(status.deleted_at);
                const isActive = selectedEditStatusId === status.id;
                const hiddenClass = isHidden ? 'bg-gray-700 text-white opacity-90' : '';
                return (
                  <Button
                    key={status.id}
                    size="sm"
                    variant="outline"
                    className={`h-9 text-white border-none transition-all ${hiddenClass} ${
                      isActive ? 'ring-2 ring-offset-1 ring-indigo-500' : ''
                    }`}
                    style={{
                      backgroundColor: status.color,
                      borderRadius: 12,
                      paddingLeft: 10,
                      paddingRight: 10,
                    }}
                    onClick={() => onSelectEditStatus(status.id)}
                  >
                    <span className="flex items-center gap-1 text-sm font-medium">
                      <span>{status.emoji}</span>
                      <span className="truncate max-w-[140px]">{status.name}</span>
                      {isHidden ? (
                        <EyeOff className="w-4 h-4 opacity-90" aria-hidden />
                      ) : (
                        <Eye className="w-4 h-4 opacity-90" aria-hidden />
                      )}
                    </span>
                  </Button>
                );
              })}
            </div>

            <div style={editModalStyles.inlineFormRow}>
              <div style={editModalStyles.fieldContainer}>
                <label style={editModalStyles.fieldLabel}>Name</label>
                <Input value={editStatusName} onChange={event => setEditStatusName(event.target.value)} />
              </div>
              <div style={{ ...editModalStyles.fieldContainer, ...editModalStyles.pickerField }}>
                <label style={editModalStyles.fieldLabel}>Color</label>
                <button
                  type="button"
                  ref={editColorPickerButtonRef}
                  style={editModalStyles.pickerButton}
                  aria-expanded={isEditColorPickerOpen}
                  onClick={onToggleEditColorPopover}
                >
                  <span style={editModalStyles.pickerButtonContent}>
                    <span
                      className="h-5 w-5 rounded-md border border-gray-200 shadow-inner"
                      style={{ backgroundColor: editStatusColor }}
                    />
                    <span className="text-[11px] font-medium text-gray-600 uppercase tracking-wide">
                      {editStatusColor}
                    </span>
                  </span>
                  <span className="text-[10px] text-gray-400">v</span>
                </button>
              </div>
              <div style={{ ...editModalStyles.fieldContainer, ...editModalStyles.pickerField }}>
                <label style={editModalStyles.fieldLabel}>Emoji</label>
                <button
                  type="button"
                  ref={editEmojiPickerButtonRef}
                  style={editModalStyles.pickerButton}
                  aria-expanded={isEditEmojiPickerOpen}
                  onClick={onToggleEditEmojiPopover}
                >
                  <span style={editModalStyles.pickerButtonContent}>
                    <span className="h-6 w-6 rounded-md bg-gray-50 border border-gray-200 flex items-center justify-center text-base">
                      {editStatusEmoji}
                    </span>
                    <span className="text-[11px] font-medium text-gray-600 uppercase tracking-wide">
                      Emoji
                    </span>
                  </span>
                  <span className="text-[10px] text-gray-400">v</span>
                </button>
              </div>
            </div>

            {editStatusFormError ? (
              <div className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-md px-2 py-1">
                {editStatusFormError}
              </div>
            ) : null}

            <div style={editModalStyles.actionsRow}>
              <Button
                size="sm"
                variant="destructive"
                className="h-8 px-3"
                disabled={!selectedEditStatus || isSavingEditStatus}
                onClick={() => void onDeleteEditStatus()}
              >
                Delete
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="h-8 px-3"
                disabled={!selectedEditStatus || isSavingEditStatus}
                onClick={onHideOrUnhideStatus}
              >
                {editStatusDeletedAt ? 'Unhide' : 'Hide'}
              </Button>
              <div style={editModalStyles.actionsRight}>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 px-3"
                  disabled={!selectedEditStatus || !isEditStatusDirty || isSavingEditStatus}
                  onClick={onCancelEditStatus}
                >
                  Cancel
                </Button>
                <Button
                  size="sm"
                  className="h-8 px-3"
                  disabled={!selectedEditStatus || !isEditStatusDirty || isSavingEditStatus}
                  onClick={() => void onApplyEditStatus()}
                >
                  {isSavingEditStatus ? 'Saving...' : 'Apply'}
                </Button>
              </div>
            </div>
          </section>

          <section style={editModalStyles.sectionCard}>
            <div style={editModalStyles.sectionHeaderRow}>
              <h4 style={editModalStyles.sectionTitle}>Tag Classes</h4>
              <span style={editModalStyles.sectionNote}>Organize tag classes and their tags.</span>
            </div>
            <div style={editModalStyles.divider} />

            <div style={editModalStyles.statusGrid}>
              {tagTypes.map(tagType => {
                const isActive = selectedTagTypeId === tagType.id;
                return (
                  <Button
                    key={tagType.id}
                    size="sm"
                    variant="outline"
                    className={`h-9 px-3 text-sm font-medium transition-all ${
                      isActive
                        ? 'ring-2 ring-offset-1 ring-indigo-500 bg-black text-white'
                        : 'bg-white text-gray-700'
                    }`}
                    onClick={() => onSelectTagType(tagType.id)}
                    style={isActive ? { backgroundColor: '#000', color: '#fff' } : undefined}
                  >
                    {tagType.name}
                  </Button>
                );
              })}

              {isAddingTagType ? (
                <div className="flex items-center gap-2 w-full max-w-sm">
                  <Input
                    value={newTagTypeName}
                    onChange={event => setNewTagTypeName(event.target.value)}
                    onKeyDown={onTagTypeKeyDown}
                    placeholder="New tag class name"
                    autoFocus
                  />
                  <Button size="sm" onClick={() => void onAddTagType()} disabled={isSavingTagType}>
                    {isSavingTagType ? 'Saving...' : 'Apply'}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setIsAddingTagType(false);
                      setNewTagTypeName('');
                      setTagTypeFormError(null);
                    }}
                    disabled={isSavingTagType}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9 px-3 text-sm font-medium bg-white"
                  onClick={() => {
                    setIsAddingTagType(true);
                    setTagTypeFormError(null);
                  }}
                >
                  + Add Tag Class
                </Button>
              )}
            </div>

            {tagTypeFormError ? (
              <div className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-md px-2 py-1 mb-2">
                {tagTypeFormError}
              </div>
            ) : null}

            <div style={editModalStyles.actionsRow}>
              <Button
                size="sm"
                variant="destructive"
                className="h-8 px-3"
                disabled={!selectedTagType || isSavingTagType}
                onClick={() => void onDeleteTagType()}
              >
                Delete
              </Button>
              <div style={editModalStyles.actionsRight}>
                {isRenamingTagType ? (
                  <>
                    <Input
                      value={editTagTypeName}
                      onChange={event => setEditTagTypeName(event.target.value)}
                      onKeyDown={event => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          void onApplyRenameTagType();
                        }
                        if (event.key === 'Escape') {
                          event.preventDefault();
                          onCancelRenameTagType();
                        }
                      }}
                      className="h-8"
                      placeholder="Tag class name"
                      autoFocus
                    />
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-8 px-3"
                      onClick={onCancelRenameTagType}
                      disabled={isSavingTagType}
                    >
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      className="h-8 px-3"
                      onClick={() => void onApplyRenameTagType()}
                      disabled={isSavingTagType}
                    >
                      {isSavingTagType ? 'Saving...' : 'Apply'}
                    </Button>
                  </>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8 px-3"
                    disabled={!selectedTagType}
                    onClick={() => {
                      setIsRenamingTagType(true);
                      setEditTagTypeName(selectedTagType?.name ?? '');
                      setTagTypeFormError(null);
                    }}
                  >
                    Rename
                  </Button>
                )}
              </div>
            </div>

            <div style={editModalStyles.divider} />

            {selectedTagType ? (
              <div className="space-y-2">
                <div className="border border-gray-200 rounded-md overflow-hidden">
                  {activeTagTypeTags.length === 0 ? (
                    <div className="px-3 py-3 text-sm text-gray-500">No tags for this class yet.</div>
                  ) : (
                    activeTagTypeTags.map(tag => {
                      const draft = tagDrafts[tag.id] ?? { name: tag.name, color: tag.color };
                      const isDirty = draft.name.trim() !== tag.name || draft.color !== tag.color;
                      const isRowSaving = tagSavingId === tag.id;
                      const isRowDeleting = tagDeletingId === tag.id;

                      return (
                        <div
                          key={tag.id}
                          className="flex items-center gap-2 px-3 py-2 border-b last:border-b-0 border-gray-100"
                        >
                          <div className="min-w-[140px]" style={{ flexBasis: '40%', flexShrink: 1 }}>
                            <Input
                              value={draft.name}
                              disabled={isRowSaving || isRowDeleting}
                              onChange={event =>
                                setTagDrafts(prev => ({
                                  ...prev,
                                  [tag.id]: { ...(prev[tag.id] ?? {}), name: event.target.value },
                                }))
                              }
                              onKeyDown={event => onTagKeyDown(event, () => void onApplyTagEdit(tag.id))}
                              className="h-8"
                            />
                          </div>
                          <div
                            className="flex items-center"
                            style={{ flexBasis: '36%', flexShrink: 1, minWidth: 0 }}
                          >
                            <button
                              type="button"
                              className="flex items-center gap-2 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm hover:border-indigo-200 transition-colors disabled:opacity-60 disabled:cursor-not-allowed w-full justify-between"
                              onClick={event => openTagColorPicker(tag.id, event.currentTarget)}
                              disabled={isRowSaving || isRowDeleting}
                            >
                              <span className="flex items-center gap-2">
                                <span
                                  className="w-5 h-5 rounded-full border border-gray-200 shadow-inner"
                                  style={{ backgroundColor: draft.color }}
                                />
                                <span className="text-[11px] font-medium text-gray-600 uppercase tracking-wide">
                                  {draft.color}
                                </span>
                              </span>
                              <span className="text-[10px] text-gray-400">v</span>
                            </button>
                          </div>
                          <div
                            className="flex items-center justify-end gap-2"
                            style={{ flexBasis: '20%', minWidth: 160, flexShrink: 0 }}
                          >
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-8 px-3 text-xs"
                              disabled={!isDirty || isRowSaving || isRowDeleting}
                              onClick={() => onCancelTagEdit(tag.id)}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="sm"
                              className="h-8 px-3 text-xs"
                              disabled={!isDirty || isRowSaving || isRowDeleting}
                              onClick={() => void onApplyTagEdit(tag.id)}
                            >
                              {isRowSaving ? 'Saving...' : 'Apply'}
                            </Button>
                            <Button
                              size="sm"
                              variant="destructive"
                              className="h-8 px-3 text-xs"
                              disabled={isRowSaving || isRowDeleting}
                              onClick={() => void onDeleteTag(tag.id)}
                            >
                              {isRowDeleting ? 'Deleting...' : 'Delete'}
                            </Button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <div className="flex items-center gap-2 px-3 py-3 border border-dashed border-gray-200 rounded-md">
                  <div className="min-w-[140px]" style={{ flexBasis: '40%', flexShrink: 1 }}>
                    <Input
                      value={newTagRowName}
                      onChange={event => setNewTagRowName(event.target.value)}
                      onKeyDown={event => onTagKeyDown(event, () => void onCreateTagRow())}
                      placeholder="New tag name"
                      className="h-8"
                    />
                  </div>
                  <div
                    className="flex items-center"
                    style={{ flexBasis: '36%', flexShrink: 1, minWidth: 0 }}
                  >
                    <button
                      type="button"
                      className="flex items-center gap-2 rounded-md border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 shadow-sm hover:border-indigo-200 transition-colors disabled:opacity-60 disabled:cursor-not-allowed w-full justify-between"
                      onClick={event => openTagColorPicker('new', event.currentTarget)}
                      disabled={tagSavingId === 'new'}
                    >
                      <span className="flex items-center gap-2">
                        <span
                          className="w-5 h-5 rounded-full border border-gray-200 shadow-inner"
                          style={{ backgroundColor: newTagRowColor }}
                        />
                        <span className="text-[11px] font-medium text-gray-600 uppercase tracking-wide">
                          {newTagRowColor}
                        </span>
                      </span>
                      <span className="text-[10px] text-gray-400">v</span>
                    </button>
                  </div>
                  <div
                    className="flex items-center justify-end gap-2"
                    style={{ flexBasis: '20%', minWidth: 160, flexShrink: 0 }}
                  >
                    <Button
                      size="sm"
                      className="h-8 px-3 text-xs"
                      disabled={tagSavingId === 'new'}
                      onClick={() => void onCreateTagRow()}
                    >
                      {tagSavingId === 'new' ? 'Saving...' : 'Add Tag'}
                    </Button>
                  </div>
                </div>

                {tagFormError ? (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-100 rounded-md px-2 py-1">
                    {tagFormError}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="text-sm text-gray-600 bg-gray-50 border border-dashed border-gray-200 rounded-md px-3 py-3">
                Add or select a tag class to manage its tags.
              </div>
            )}
          </section>
        </div>
      </div>

      <div
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: POPOVER_Z,
          pointerEvents:
            isEditColorPickerOpen || tagColorPicker || isEditEmojiPickerOpen ? 'auto' : 'none',
          isolation: 'isolate',
        }}
      >
        <ColorGridPopover
          isOpen={isEditColorPickerOpen}
          position={editColorPopoverPosition}
          popoverRef={editColorPopoverRef}
          selectedColor={editStatusColor}
          onSelect={color => {
            setEditStatusColor(color);
            closeEditColorPopover();
          }}
        />

        <ColorGridPopover
          isOpen={!!tagColorPicker}
          position={tagColorPicker?.position ?? null}
          popoverRef={tagColorPopoverRef}
          selectedColor={
            tagColorPicker?.targetId === 'new'
              ? newTagRowColor
              : tagColorPicker?.targetId
              ? tagDrafts[tagColorPicker.targetId]?.color ?? statusColorOptions[0]
              : statusColorOptions[0]
          }
          onSelect={color => {
            if (!tagColorPicker) {
              return;
            }

            if (tagColorPicker.targetId === 'new') {
              setNewTagRowColor(color);
            } else {
              setTagDrafts(prev => ({
                ...prev,
                [tagColorPicker.targetId]: {
                  ...(prev[tagColorPicker.targetId] ?? {}),
                  color,
                  name:
                    prev[tagColorPicker.targetId]?.name ??
                    activeTagTypeTags.find(tag => tag.id === tagColorPicker.targetId)?.name ??
                    '',
                },
              }));
            }

            closeTagColorPicker();
          }}
        />

        <EmojiGridPopover
          isOpen={isEditEmojiPickerOpen}
          position={editEmojiPopoverPosition}
          popoverRef={editEmojiPopoverRef}
          selectedEmoji={editStatusEmoji}
          emojiOptions={selectedEmojiOptions}
          onSelect={emoji => {
            setEditStatusEmoji(emoji);
            closeEditEmojiPopover();
          }}
        />
      </div>
    </>,
    document.body,
  );
}
