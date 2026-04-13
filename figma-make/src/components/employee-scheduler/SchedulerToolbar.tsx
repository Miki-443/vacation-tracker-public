import type {
  CSSProperties as ReactCSSProperties,
  Dispatch,
  RefObject,
  SetStateAction,
} from 'react';
import {
  Brush,
  Bot,
  Calendar,
  CreditCard,
  Eraser,
  MousePointer,
  PaintBucket,
  PaintRoller,
  Palette,
  Settings,
  Users,
} from 'lucide-react';

import { Button } from '../ui/button';
import { AddStatusPopover } from './AddStatusPopover';
import { markerPalette, type MarkerType } from './constants';
import type { StatusDefinition } from './schedulerTypes';

type SchedulerToolbarProps = {
  selectedTool: string;
  selectTool: (toolId: string) => void;
  selectedSortColumn: string | null;
  onOpenEditStatuses: () => void;
  onOpenManageAccess: () => void;
  onOpenAutomation: () => void;
  companyId: string | null;
  addStatusButtonRef: RefObject<HTMLButtonElement | null>;
  isAddStatusOpen: boolean;
  addStatusPosition: { top: number; left: number; width: number } | null;
  handleOpenAddStatus: () => void;
  handleCloseAddStatus: () => void;
  newStatusName: string;
  setNewStatusName: Dispatch<SetStateAction<string>>;
  newStatusColor: string;
  setNewStatusColor: Dispatch<SetStateAction<string>>;
  newStatusEmoji: string;
  setNewStatusEmoji: Dispatch<SetStateAction<string>>;
  isSavingStatus: boolean;
  statusFormError: string | null;
  handleApplyNewStatus: () => Promise<void>;
  colorPickerButtonRef: RefObject<HTMLButtonElement | null>;
  emojiPickerButtonRef: RefObject<HTMLButtonElement | null>;
  isColorPickerOpen: boolean;
  isEmojiPickerOpen: boolean;
  handleToggleColorPopover: () => void;
  handleToggleEmojiPopover: () => void;
  colorPopoverPosition: { top: number; left: number } | null;
  emojiPopoverPosition: { top: number; left: number } | null;
  colorPopoverRef: RefObject<HTMLDivElement | null>;
  emojiPopoverRef: RefObject<HTMLDivElement | null>;
  closeColorPopover: () => void;
  closeEmojiPopover: () => void;
  selectedEmojiOptions: string[];
  paletteStatuses: StatusDefinition[];
  selectedMarker: MarkerType | null;
  selectedStatus: string | null;
  selectStatus: (statusId: string) => void;
  selectMarker: (marker: MarkerType) => void;
};

export function SchedulerToolbar({
  selectedTool,
  selectTool,
  selectedSortColumn,
  onOpenEditStatuses,
  onOpenManageAccess,
  onOpenAutomation,
  companyId,
  addStatusButtonRef,
  isAddStatusOpen,
  addStatusPosition,
  handleOpenAddStatus,
  handleCloseAddStatus,
  newStatusName,
  setNewStatusName,
  newStatusColor,
  setNewStatusColor,
  newStatusEmoji,
  setNewStatusEmoji,
  isSavingStatus,
  statusFormError,
  handleApplyNewStatus,
  colorPickerButtonRef,
  emojiPickerButtonRef,
  isColorPickerOpen,
  isEmojiPickerOpen,
  handleToggleColorPopover,
  handleToggleEmojiPopover,
  colorPopoverPosition,
  emojiPopoverPosition,
  colorPopoverRef,
  emojiPopoverRef,
  closeColorPopover,
  closeEmojiPopover,
  selectedEmojiOptions,
  paletteStatuses,
  selectedMarker,
  selectedStatus,
  selectStatus,
  selectMarker,
}: SchedulerToolbarProps) {
  return (
    <div className="bg-white border-b border-gray-200 px-6 py-4 flex-none">
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <Calendar className="w-5 h-5 text-gray-600" />
              <span className="font-medium text-gray-700">Tools</span>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant={selectedTool === 'brush' ? 'default' : 'outline'}
                className="h-8"
                onClick={() => selectTool('brush')}
              >
                <Brush className="w-4 h-4 mr-1" />
                Brush
              </Button>
              <Button
                size="sm"
                variant={selectedTool === 'eraser' ? 'default' : 'outline'}
                className="h-8"
                onClick={() => selectTool('eraser')}
              >
                <Eraser className="w-4 h-4 mr-1" />
                Eraser
              </Button>
              <Button
                size="sm"
                variant={selectedTool === 'fill' ? 'default' : 'outline'}
                className="h-8"
                onClick={() => selectTool('fill')}
              >
                <PaintBucket className="w-4 h-4 mr-1" />
                Fill
              </Button>
              <Button
                size="sm"
                variant={selectedTool === 'roller' ? 'default' : 'outline'}
                className="h-8"
                onClick={() => selectTool('roller')}
                disabled={!selectedSortColumn}
                title="Roller (apply to same tag group)"
                aria-label="Roller (apply to same tag group)"
              >
                <PaintRoller className="w-4 h-4 mr-1" />
                Roller
              </Button>
              <Button
                size="sm"
                variant={selectedTool === 'selection' ? 'default' : 'outline'}
                className="h-8"
                onClick={() => selectTool('selection')}
              >
                <MousePointer className="w-4 h-4 mr-1" />
                Selection
              </Button>
            </div>
          </div>

          <div className="flex gap-2">
            <Button size="sm" variant="outline" className="h-8" onClick={onOpenEditStatuses}>
              <Settings className="w-4 h-4 mr-1" />
              Edit Tags and Statuses
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              onClick={onOpenManageAccess}
              disabled={!companyId}
            >
              <Users className="w-4 h-4 mr-1" />
              Manage Access
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="h-8"
              onClick={onOpenAutomation}
              disabled={!companyId}
            >
              <Bot className="w-4 h-4 mr-1" />
              Automation
            </Button>
            <Button size="sm" variant="outline" className="h-8">
              <CreditCard className="w-4 h-4 mr-1" />
              Upgrade Plan
            </Button>
          </div>
        </div>

        <div className="flex items-start gap-8">
          <div className="flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <Palette className="w-5 h-5 text-gray-600" />
              <span className="font-medium text-gray-700">Palette</span>

              <div className="flex gap-2 ml-4 relative">
                <AddStatusPopover
                  buttonRef={addStatusButtonRef}
                  isOpen={isAddStatusOpen}
                  position={addStatusPosition}
                  onOpen={handleOpenAddStatus}
                  onClose={handleCloseAddStatus}
                  statusName={newStatusName}
                  onChangeStatusName={event => setNewStatusName(event.target.value)}
                  statusColor={newStatusColor}
                  statusEmoji={newStatusEmoji}
                  isSaving={isSavingStatus}
                  error={statusFormError}
                  onApply={() => void handleApplyNewStatus()}
                  colorPickerButtonRef={colorPickerButtonRef}
                  emojiPickerButtonRef={emojiPickerButtonRef}
                  isColorPickerOpen={isColorPickerOpen}
                  isEmojiPickerOpen={isEmojiPickerOpen}
                  onToggleColorPopover={handleToggleColorPopover}
                  onToggleEmojiPopover={handleToggleEmojiPopover}
                  colorPopoverPosition={colorPopoverPosition}
                  emojiPopoverPosition={emojiPopoverPosition}
                  colorPopoverRef={colorPopoverRef}
                  emojiPopoverRef={emojiPopoverRef}
                  onSelectColor={color => {
                    setNewStatusColor(color);
                    closeColorPopover();
                  }}
                  onSelectEmoji={emoji => {
                    setNewStatusEmoji(emoji);
                    closeEmojiPopover();
                  }}
                  emojiOptions={selectedEmojiOptions}
                />

                {paletteStatuses.map(status => {
                  const isActive = selectedMarker ? false : selectedStatus === status.id;
                  return (
                    <Button
                      key={status.id}
                      size="sm"
                      variant="outline"
                      className={`h-8 text-white border-none transition-all hover:brightness-95 ${
                        isActive ? 'scale-95' : ''
                      }`}
                      style={{
                        backgroundColor: status.color,
                        filter: isActive ? 'brightness(0.9)' : undefined,
                      }}
                      onClick={() => selectStatus(status.id)}
                    >
                      {status.emoji} {status.label}
                    </Button>
                  );
                })}
                {markerPalette.map(marker => {
                  const isActive = selectedMarker === marker.id;

                  return (
                    <Button
                      key={marker.id}
                      size="sm"
                      variant="outline"
                      className={`h-8 scheduler-marker-button ${isActive ? 'scheduler-marker-button--active' : ''}`}
                      style={{ '--marker-color': marker.color } as ReactCSSProperties}
                      onClick={() => selectMarker(marker.id)}
                    >
                      <span className="scheduler-marker-swatch mr-2" />
                      <span>{marker.label}</span>
                    </Button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
