import type {
  ChangeEvent as ReactChangeEvent,
  CSSProperties as ReactCSSProperties,
  Dispatch,
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  RefObject,
  SetStateAction,
} from 'react';
import { ArrowUpDown, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { EmployeeNameTicker } from './EmployeeNameTicker';
import { ReportFilterButton } from './ReportFilterButton';
import { renderTagLabel } from './tagLabel';
import type {
  BootstrapCompany,
  BootstrapEmployee,
  BootstrapTag,
  BootstrapTagType,
} from '../../../../hooks/useBootstrapTenant';
import type { CalendarDay } from './calendar';
import {
  CALENDAR_CELL_WIDTH,
  STATUS_HORIZONTAL_INSET,
  TAG_CELL_SIZE,
  TAG_CELL_STRIDE,
  TAG_ITEM_DIAMETER,
  TAG_ITEM_INSET,
  TAG_LABEL_TOP_OFFSET,
  Z_LAYERS,
  scaleOptions,
} from './constants';
import type {
  EmployeeMarkerEntry,
  HorizontalStatusGroup,
  MonthSegment,
  ScheduleMatrix,
  StatusDefinition,
  VerticalStatusGroup,
} from './schedulerTypes';

type CalendarCellMeta = {
  employeeId: string;
  dayKey: string;
  isWeekend: boolean;
  employeeIndex: number;
  dayIndex: number;
};

type TagPopoverTarget = {
  employeeId: string;
  tagTypeId: string;
};

type SchedulerMainTableProps = {
  companyId: string | null;
  companies: BootstrapCompany[];
  setCompanyId: (companyId: string) => void;
  handleCreateCompany: () => Promise<void>;
  user: { id: string } | null;
  isReportFilterDirty: boolean;
  isReportFilterOpen: boolean;
  setIsReportFilterOpen: Dispatch<SetStateAction<boolean>>;
  scaleIndex: number;
  handleScalePreset: (index: number) => void;
  scaleValue: number;
  tagColumns: string[];
  tagTypeLookup: Map<string, BootstrapTagType>;
  tagsByTypeId: Map<string, BootstrapTag[]>;
  selectedSortColumn: string | null;
  selectSortColumn: (column: string) => void;
  isAddingEmployee: boolean;
  newEmployeeInputRef: RefObject<HTMLInputElement | null>;
  newEmployeeName: string;
  isCreatingEmployee: boolean;
  setNewEmployeeName: Dispatch<SetStateAction<string>>;
  handleNewEmployeeKeyDown: (event: ReactKeyboardEvent<HTMLInputElement>) => void;
  setIsAddingEmployee: Dispatch<SetStateAction<boolean>>;
  setEditingEmployeeId: Dispatch<SetStateAction<string | null>>;
  setEditingName: Dispatch<SetStateAction<string>>;
  calendarHeaderRef: RefObject<HTMLDivElement | null>;
  calendarPixelWidth: number;
  calendarDays: CalendarDay[];
  isTodayDay: (day: CalendarDay) => boolean;
  tableViewportRef: RefObject<HTMLDivElement | null>;
  tableViewportMaxHeight: number | null;
  tableScaledHeight: number | null;
  scaledTableRef: RefObject<HTMLDivElement | null>;
  getVerticalTagGroups: (column: string, employeeList?: BootstrapEmployee[]) => VerticalStatusGroup[];
  statusTypes: StatusDefinition[];
  getStatusColor: (statusId: string) => string;
  filteredEmployees: BootstrapEmployee[];
  openTagPopover: (anchor: HTMLElement, target: TagPopoverTarget) => void;
  tagData: Record<string, Record<string, string | null>>;
  tagPopoverTarget: TagPopoverTarget | null;
  selectedEmployee: string | null;
  setSelectedEmployee: Dispatch<SetStateAction<string | null>>;
  hoveredEmployee: string | null;
  setHoveredEmployee: Dispatch<SetStateAction<string | null>>;
  editingEmployeeId: string | null;
  editingInputRef: RefObject<HTMLInputElement | null>;
  editingName: string;
  pendingEmployeeId: string | null;
  handleEditKeyDown: (
    event: ReactKeyboardEvent<HTMLInputElement>,
    employeeId: string,
  ) => void;
  tableScale: string;
  softDeleteEmployee: (employeeId: string) => Promise<void>;
  calendarRef: RefObject<HTMLDivElement | null>;
  clearHoverIndicator: () => void;
  monthSegments: MonthSegment[];
  calendarBodyRef: RefObject<HTMLDivElement | null>;
  hoverIndicatorRef: RefObject<HTMLDivElement | null>;
  getConsecutiveGroups: (employeeId: string) => HorizontalStatusGroup[];
  scheduleData: ScheduleMatrix;
  selectedTool: string;
  hoveredDayIndex: number | null;
  rollerHoverGroup: string[] | null;
  employeeMarkers: Map<string, EmployeeMarkerEntry>;
  handleCellMouseDown: (event: ReactMouseEvent<HTMLDivElement>, meta: CalendarCellMeta) => void;
  handleCellMouseEnter: (event: ReactMouseEvent<HTMLDivElement>, meta: CalendarCellMeta) => void;
  handleCellMouseLeave: () => void;
  handleCellMouseUp: () => void;
};

export function SchedulerMainTable({
  companyId,
  companies,
  setCompanyId,
  handleCreateCompany,
  user,
  isReportFilterDirty,
  isReportFilterOpen,
  setIsReportFilterOpen,
  scaleIndex,
  handleScalePreset,
  scaleValue,
  tagColumns,
  tagTypeLookup,
  tagsByTypeId,
  selectedSortColumn,
  selectSortColumn,
  isAddingEmployee,
  newEmployeeInputRef,
  newEmployeeName,
  isCreatingEmployee,
  setNewEmployeeName,
  handleNewEmployeeKeyDown,
  setIsAddingEmployee,
  setEditingEmployeeId,
  setEditingName,
  calendarHeaderRef,
  calendarPixelWidth,
  calendarDays,
  isTodayDay,
  tableViewportRef,
  tableViewportMaxHeight,
  tableScaledHeight,
  scaledTableRef,
  getVerticalTagGroups,
  statusTypes,
  getStatusColor,
  filteredEmployees,
  openTagPopover,
  tagData,
  tagPopoverTarget,
  selectedEmployee,
  setSelectedEmployee,
  hoveredEmployee,
  setHoveredEmployee,
  editingEmployeeId,
  editingInputRef,
  editingName,
  pendingEmployeeId,
  handleEditKeyDown,
  tableScale,
  softDeleteEmployee,
  calendarRef,
  clearHoverIndicator,
  monthSegments,
  calendarBodyRef,
  hoverIndicatorRef,
  getConsecutiveGroups,
  scheduleData,
  selectedTool,
  hoveredDayIndex,
  rollerHoverGroup,
  employeeMarkers,
  handleCellMouseDown,
  handleCellMouseEnter,
  handleCellMouseLeave,
  handleCellMouseUp,
}: SchedulerMainTableProps) {
  return (
    <div className="bg-white border border-gray-300 rounded-2xl overflow-hidden max-h-full flex flex-col min-h-0">
          {/* Table Title */}
          <div className="px-6 py-4 border-b border-gray-200 bg-gray-50 flex-none">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Users className="w-5 h-5 text-gray-600" />
                <Select value={companyId ?? ''} onValueChange={setCompanyId}>
                  <SelectTrigger className="w-[220px] h-8 border-none bg-transparent shadow-none">
                    <SelectValue
                      placeholder={companies.length > 0 ? 'Select workspace' : 'No workspaces'}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {companies.map(company => (
                      <SelectItem key={company.id} value={company.id}>
                        {company.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8"
                  onClick={() => void handleCreateCompany()}
                  disabled={!user}
                  title={user ? 'Create new company' : 'Sign in to create a company'}
                >
                  <Plus className="w-4 h-4 mr-1" />
                  New
                </Button>
              </div>
              
              <div className="flex items-center gap-3">
                <ReportFilterButton
                  isDirty={isReportFilterDirty}
                  isOpen={isReportFilterOpen}
                  onOpen={() => setIsReportFilterOpen(true)}
                />
                <span className="text-sm text-gray-600 whitespace-nowrap select-none">Zoom:</span>
                <div className="zoom-slider w-44">
                  <div
                    className="zoom-slider__ticks"
                    role="radiogroup"
                    aria-label="Zoom levels"
                    style={{ '--zoom-slider-count': `${scaleOptions.length}` } as ReactCSSProperties}
                  >
                    {scaleOptions.map((option, index) => {
                      const isActive = scaleIndex === index;

                      return (
                        <button
                          key={option}
                          type="button"
                          className="zoom-slider__tick"
                          data-active={isActive ? 'true' : undefined}
                          role="radio"
                          aria-checked={isActive}
                          aria-label={`Zoom ${option}%`}
                          onClick={() => handleScalePreset(index)}
                        >
                          <span className="zoom-slider__tick-mark" />
                          <span className="zoom-slider__label">{option}%</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Table Grid Header (non-scrollable, stays attached under the toolbar) */}
          <div className="flex-none bg-white border-b border-gray-200">
            <div style={{ height: `${48 * (scaleValue || 1)}px` }} className="relative w-full">
              <div
                className="absolute left-0 top-0 flex origin-top-left select-none"
                style={{
                  transform: `scale(${scaleValue || 1})`,
                  transformOrigin: 'top left',
                  width: `${100 / (scaleValue || 1)}%`,
                }}
              >
                {/* Fixed Left Header */}
                <div className="flex-shrink-0 bg-white">
                  <div className="flex bg-white">
                    {/* Tag Grid Column Header */}
                    <div
                      className="border-r border-gray-200 bg-gray-50 flex"
                      style={{ width: `${TAG_CELL_SIZE * tagColumns.length}px` }}
                    >
                      {/* Tag Column Headers - fixed 32px width each */}
                      {tagColumns.map(column => {
                        const tagType = tagTypeLookup.get(column);
                        const tagTypeTags = tagsByTypeId.get(column) ?? [];
                        const columnLabel = tagType?.name ?? (tagTypeTags[0]?.name ?? 'Tag');

                        return (
                          <div
                            key={column}
                            className="w-8 h-12 flex flex-col items-center justify-center border-r border-gray-200 last:border-r-0"
                            title={columnLabel}
                          >
                            <span className="font-medium text-gray-700 text-xs">
                              {columnLabel.slice(0, 3).toUpperCase()}
                            </span>
                            <Button
                              size="sm"
                              variant={selectedSortColumn === column ? 'default' : 'ghost'}
                              className="h-3 w-3 p-0 mt-0.5"
                              onClick={() => selectSortColumn(column)}
                            >
                              <ArrowUpDown className="w-2 h-2" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Employee Column Header */}
                    <div
                      className="h-12 px-4 border-r border-gray-200 bg-gray-50 flex items-center"
                      style={{ width: '224px' }}
                    >
                      <div className="flex items-center justify-between w-full gap-2">
                        <span className="font-medium text-gray-700">Team Members</span>
                        {isAddingEmployee ? (
                          <Input
                            ref={newEmployeeInputRef}
                            value={newEmployeeName}
                            disabled={isCreatingEmployee}
                            onChange={(event: ReactChangeEvent<HTMLInputElement>) =>
                              setNewEmployeeName(event.target.value)
                            }
                            onKeyDown={handleNewEmployeeKeyDown}
                            placeholder="New name"
                            className="h-8"
                          />
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-8"
                            onClick={() => {
                              setIsAddingEmployee(true);
                              setNewEmployeeName('');
                              setEditingEmployeeId(null);
                              setEditingName('');
                            }}
                          >
                            <Plus className="w-4 h-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Calendar Header (horizontally synced with the calendar body) */}
                <div
                  ref={calendarHeaderRef}
                  className="flex-1 overflow-y-hidden overflow-x-hidden relative select-none"
                >
                  <div
                    className="flex bg-gray-50"
                    style={{ width: `${calendarPixelWidth}px` }}
                  >
                    {calendarDays.map(day => {
                      const isToday = isTodayDay(day);

                      return (
                        <div
                          key={day.key}
                          className={`relative h-12 flex items-center justify-center flex-shrink-0 ${
                            day.isWeekend ? 'bg-gray-100' : ''
                          } ${
                            day.isFirstOfMonth
                              ? 'border-l-4 border-l-gray-400 border-r border-r-gray-200 last:border-r-0'
                              : 'border-r border-r-gray-200 last:border-r-0'
                          }`}
                          style={{
                            width: `${CALENDAR_CELL_WIDTH}px`,
                          }}
                        >
                          <span
                            className="text-xs"
                            style={{
                              color: isToday ? '#dc2626' : day.isWeekend ? '#9ca3af' : '#4b5563',
                              fontWeight: isToday ? 600 : 500,
                            }}
                          >
                            {day.dayNumber.toString().padStart(2, '0')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Table Content Container */}
          <div
            ref={tableViewportRef}
            className="overflow-y-auto overflow-x-hidden"
            style={{ maxHeight: tableViewportMaxHeight ?? undefined }}
          >
            <div
              style={{
                height: tableScaledHeight ?? undefined
              }}
              className="relative w-full"
            >
              <div
                ref={scaledTableRef}
                className="absolute left-0 top-0 flex origin-top-left transition-transform duration-200 select-none"
                style={{
                  transform: `scale(${scaleValue || 1})`,
                  transformOrigin: 'top left',
                  width: `${100 / (scaleValue || 1)}%`
                }}
              >
            {/* Fixed Left Section */}
            <div className="flex-shrink-0 bg-white">
              {/* Fixed Body */}
              <div className="relative">
                {/* Render vertical bars for ABC columns */}
                {tagColumns.map((column, columnIndex) => {
                  const verticalGroups = getVerticalTagGroups(column);
                  return verticalGroups.map((group, groupIndex) => {
                    const statusType = statusTypes.find(s => s.id === group.statusId);
                    const barHeight =
                      (group.endEmployeeIndex - group.startEmployeeIndex + 1) * TAG_CELL_STRIDE -
                      TAG_ITEM_INSET * 2;

                    return (
                      <div
                        key={`vertical-group-${column}-${groupIndex}`}
                        className="absolute rounded-full flex flex-col items-center justify-start text-xs text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-indigo-500"
                        style={{
                          backgroundColor: getStatusColor(group.statusId),
                          width: `${TAG_ITEM_DIAMETER}px`,
                          left: `${columnIndex * TAG_CELL_SIZE + TAG_ITEM_INSET}px`,
                          top: `${group.startEmployeeIndex * TAG_CELL_STRIDE + TAG_ITEM_INSET}px`,
                          height: `${barHeight}px`,
                          zIndex: Z_LAYERS.status,
                          paddingTop: `${TAG_LABEL_TOP_OFFSET}px`,
                        }}
                        role="button"
                        tabIndex={0}
                        title={statusType?.label}
                        onClick={(event: ReactMouseEvent<HTMLDivElement>) => {
                          event.stopPropagation();
                          const rect = event.currentTarget.getBoundingClientRect();
                          const relativeY = event.clientY - rect.top;
                          const offsetIndex = Math.floor(relativeY / TAG_CELL_STRIDE);
                          const targetIndex = Math.min(
                            group.startEmployeeIndex + Math.max(offsetIndex, 0),
                            group.endEmployeeIndex
                          );
                          const targetEmployee = filteredEmployees[targetIndex];

                          if (targetEmployee) {
                            openTagPopover(event.currentTarget, {
                              employeeId: targetEmployee.id,
                              tagTypeId: column,
                            });
                          }
                        }}
                        onKeyDown={(event: ReactKeyboardEvent<HTMLDivElement>) => {
                          if (event.key === 'Enter' || event.key === ' ') {
                            event.preventDefault();
                            openTagPopover(event.currentTarget, {
                              employeeId: group.employeeIds[0],
                              tagTypeId: column,
                            });
                          }
                        }}
                      >
                        {renderTagLabel(statusType?.label ?? '', barHeight - TAG_LABEL_TOP_OFFSET * 2)}
                      </div>
                    );
                  });
                })}

                {filteredEmployees.map(employee => (
                  <div
                    key={employee.id}
                    className={`relative flex bg-white transition-colors ${
                      selectedEmployee === employee.id
                        ? 'bg-blue-50'
                        : 'hover:bg-gray-50'
                    }`}
                    style={{ height: `${TAG_CELL_SIZE}px` }}
                  >
                    {/* Tag Grid Column Body */}
                    <div
                      className="border-r border-b border-gray-200 flex"
                      style={{ width: `${TAG_CELL_SIZE * tagColumns.length}px`, height: `${TAG_CELL_SIZE}px` }}
                    >
                      {/* Tag Columns - fixed 32x32px */}
                      {tagColumns.map(column => {
                        const tagStatus = tagData[employee.id]?.[column];
                        const statusType = statusTypes.find(s => s.id === tagStatus);
                        const verticalGroups = getVerticalTagGroups(column);
                        const isPartOfVerticalGroup = verticalGroups.some(group => 
                          group.employeeIds.includes(employee.id) && group.employeeIds.length > 1
                        );
                        const isActiveTagPopover =
                          tagPopoverTarget?.employeeId === employee.id && tagPopoverTarget.tagTypeId === column;
                        
                        return (
                          <div 
                            key={column}
                            className={`w-8 h-8 flex items-center justify-center border-r border-gray-200 last:border-r-0 relative cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-indigo-500 transition-colors ${isActiveTagPopover ? 'bg-indigo-50' : ''}`}
                            role="button"
                            tabIndex={0}
                            title={statusType?.label ?? 'Assign tag'}
                            aria-pressed={isActiveTagPopover}
                            onClick={(event: ReactMouseEvent<HTMLDivElement>) =>
                              openTagPopover(event.currentTarget, {
                                employeeId: employee.id,
                                tagTypeId: column
                              })
                            }
                            onKeyDown={(event: ReactKeyboardEvent<HTMLDivElement>) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault();
                                openTagPopover(event.currentTarget, {
                                  employeeId: employee.id,
                                  tagTypeId: column
                                });
                              }
                            }}
                          >
                            {/* Only show individual circles if not part of a vertical group */}
                            {tagStatus && !isPartOfVerticalGroup && (
                              <div
                                className="w-7 h-7 rounded-full flex items-center justify-center text-xs text-white"
                                style={{
                                  backgroundColor: getStatusColor(tagStatus),
                                  zIndex: Z_LAYERS.status
                                }}
                              >
                                {renderTagLabel(statusType?.label ?? '', TAG_ITEM_DIAMETER)}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    
                    {/* Employee Info Column */}
                    <div
                      className="px-4 border-r border-b border-gray-200 relative flex items-center"
                      style={{ height: `${TAG_CELL_SIZE}px`, width: '224px' }}
                      onMouseEnter={() => setHoveredEmployee(employee.id)}
                      onMouseLeave={() => setHoveredEmployee(null)}
                    >
                      <div
                        className="flex items-center gap-3 cursor-pointer w-full"
                        onClick={() => {
                          if (editingEmployeeId === employee.id) {
                            return;
                          }

                          setSelectedEmployee(selectedEmployee === employee.id ? null : employee.id);
                        }}
                      >
                        {editingEmployeeId === employee.id ? (
                          <Input
                            ref={editingInputRef}
                            value={editingName}
                            disabled={pendingEmployeeId === employee.id}
                            onChange={(event: ReactChangeEvent<HTMLInputElement>) =>
                              setEditingName(event.target.value)
                            }
                            onKeyDown={(event: ReactKeyboardEvent<HTMLInputElement>) =>
                              handleEditKeyDown(event, employee.id)
                            }
                            onClick={(event: ReactMouseEvent<HTMLInputElement>) => event.stopPropagation()}
                            className="h-7"
                          />
                        ) : (
                          <EmployeeNameTicker
                            name={employee.name}
                            scale={tableScale}
                            containerClassName="text-xl"
                          />
                        )}
                      </div>

                      {/* Hover buttons */}
                      {hoveredEmployee === employee.id && editingEmployeeId !== employee.id && (
                        <div className="absolute right-4 flex gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-6 w-6 p-0 rounded-md bg-white/80 text-gray-700 shadow-sm transition-colors transition-transform duration-150 hover:bg-white hover:shadow-md active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-blue-500"
                            onClick={(event: ReactMouseEvent<HTMLButtonElement>) => {
                              event.stopPropagation();
                              setEditingEmployeeId(employee.id);
                              setEditingName(employee.name);
                              setIsAddingEmployee(false);
                              setNewEmployeeName('');
                            }}
                            disabled={pendingEmployeeId === employee.id}
                          >
                            <Pencil className="w-3 h-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="group h-6 w-6 p-0 rounded-md bg-red-100/80 text-gray-700 shadow-sm transition-colors transition-transform duration-150 hover:bg-red-100 active:bg-red-200 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 focus-visible:ring-red-400"
                            onClick={(event: ReactMouseEvent<HTMLButtonElement>) => {
                              event.stopPropagation();
                              void softDeleteEmployee(employee.id);
                            }}
                            disabled={pendingEmployeeId === employee.id}
                          >
                            <Trash2 className="w-3 h-3 text-red-500 transition-colors group-hover:text-red-600 group-active:text-red-700" />
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Scrollable Calendar Section */}
            <div
              ref={calendarRef}
              className="flex-1 overflow-y-hidden overflow-x-hidden relative select-none"
              onMouseLeave={clearHoverIndicator}
            >
              {/* Month Background Labels */}
              <div
                className="absolute inset-y-0 left-0 pointer-events-none"
                style={{
                  // Keep the month label above weekend shading but behind the row gridlines/cells.
                  zIndex: 1,
                  width: `${calendarPixelWidth}px`
                }}
              >
                {monthSegments.map(month => {
                  const availableWidth = month.dayCount * CALENDAR_CELL_WIDTH;

                  return (
                    <div
                      key={month.key}
                      className="absolute flex items-center justify-center text-gray-300 font-medium overflow-hidden"
                      style={{
                        width: `${availableWidth}px`,
                        height: '200px',
                        left: `${month.startIndex * CALENDAR_CELL_WIDTH}px`,
                        top: '0px',
                        fontSize: '200px',
                        lineHeight: '1',
                         letterSpacing: '0.12em',
                         whiteSpace: 'nowrap',
                         opacity: 0.22
                       }}
                     >
                       {month.label}
                     </div>
                  );
                })}
              </div>

              {/* Calendar Body */}
              <div ref={calendarBodyRef} className="relative z-[2] bg-white">
                <div
                  ref={hoverIndicatorRef}
                  className="pointer-events-none absolute w-7 h-7 rounded-full bg-gray-200 opacity-0 transition-opacity duration-100"
                  style={{ zIndex: Z_LAYERS.hover }}
                />
                {filteredEmployees.map((employee, employeeIndex) => {
                  const consecutiveGroups = getConsecutiveGroups(employee.id);

                  return (
                    <div
                      key={employee.id}
                      className={`flex relative bg-white transition-colors ${
                        selectedEmployee === employee.id
                          ? 'bg-blue-50'
                          : 'hover:bg-gray-50'
                      }`}
                      style={{ height: `${TAG_CELL_SIZE}px` }}
                    >
                      {/* Render merged status bars for consecutive groups */}
                      {consecutiveGroups.map((group, groupIndex) => {
                        const statusType = statusTypes.find(s => s.id === group.statusId);
                        return (
                          <div
                            key={`group-${employee.id}-${groupIndex}`}
                            className="absolute h-7 rounded-full flex items-center justify-start pl-2 text-xs text-white"
                            style={{
                              backgroundColor: getStatusColor(group.statusId),
                              left: `${group.startIndex * CALENDAR_CELL_WIDTH + STATUS_HORIZONTAL_INSET}px`, // Center in first cell
                              width: `${(group.endIndex - group.startIndex + 1) * CALENDAR_CELL_WIDTH - STATUS_HORIZONTAL_INSET * 2}px`, // Span across cells
                              top: '2px', // Center vertically in 8px height
                              zIndex: Z_LAYERS.status,
                              pointerEvents: 'none'
                            }}
                            title={statusType?.label}
                          >
                            {statusType?.emoji}
                          </div>
                        );
                      })}
                      
                      {calendarDays.map((day, dayIndex) => {
                        const status = scheduleData[employee.id]?.[day.key];
                        const isPartOfGroup = consecutiveGroups.some(group =>
                          group.dayKeys.includes(day.key)
                        );
                        const statusDefinition = status ? statusTypes.find(s => s.id === status) : null;
                        const statusLabel = statusDefinition?.label;
                        const cellKey = `${employee.id}-${day.key}`;
                        const isToday = isTodayDay(day);
                        const isFillHoverActive =
                          selectedTool === 'fill' && hoveredDayIndex === dayIndex && !day.isWeekend;
                        const isRollerHoverActive =
                          selectedTool === 'roller' &&
                          hoveredDayIndex === dayIndex &&
                          !day.isWeekend &&
                          (rollerHoverGroup?.includes(employee.id) ?? false);
                        const markerEntry = employeeMarkers.get(employee.id);
                        const hasBirthdayMarker = markerEntry?.birthday.has(day.key);
                        const hasFirstDayMarker = markerEntry?.firstDay.has(day.key);
                        const firstDayStart = markerEntry?.firstDayStart ?? null;
                        const markerYearValue =
                          firstDayStart && hasFirstDayMarker ? day.year - firstDayStart.getFullYear() : null;

                        return (
                          <div
                            key={cellKey}
                            className={`flex items-center justify-center cursor-pointer transition-colors flex-shrink-0 relative ${
                              day.isFirstOfMonth
                                ? 'border-l-4 border-l-gray-400 border-r border-b border-gray-200 last:border-r-0'
                                : 'border-r border-b border-gray-200 last:border-r-0'
                            }`}
                            style={{
                              width: `${CALENDAR_CELL_WIDTH}px`,
                              height: `${TAG_CELL_SIZE}px`,
                              backgroundColor: day.isWeekend ? 'rgba(243, 244, 246, 0.82)' : undefined
                            }}
                            data-calendar-cell="true"
                            data-employee-id={employee.id}
                            data-day-key={day.key}
                            data-is-weekend={day.isWeekend}
                            data-employee-index={employeeIndex}
                            data-day-index={dayIndex}
                            title={statusLabel}
                            onMouseDown={(event: ReactMouseEvent<HTMLDivElement>) =>
                              handleCellMouseDown(event, {
                                employeeId: employee.id,
                                dayKey: day.key,
                                isWeekend: day.isWeekend,
                                employeeIndex,
                                dayIndex
                              })
                            }
                            onMouseEnter={(event: ReactMouseEvent<HTMLDivElement>) =>
                              handleCellMouseEnter(event, {
                                employeeId: employee.id,
                                dayKey: day.key,
                                isWeekend: day.isWeekend,
                                employeeIndex,
                                dayIndex
                              })
                            }
                            onMouseLeave={handleCellMouseLeave}
                            onMouseUp={handleCellMouseUp}
                          >
                            {isToday && (
                              <div
                                className="pointer-events-none absolute inset-[2px] rounded-full"
                                style={{
                                  zIndex: Z_LAYERS.today,
                                  backgroundColor: 'rgba(220, 38, 38, 0.18)'
                                }}
                              />
                            )}
                            {(isFillHoverActive || isRollerHoverActive) && (
                              <div
                                className="pointer-events-none absolute inset-0 flex items-center justify-center"
                                style={{ zIndex: Z_LAYERS.hover }}
                              >
                                <div className="w-7 h-7 rounded-full bg-gray-200" />
                              </div>
                            )}
                            {(hasBirthdayMarker || hasFirstDayMarker) && (
                              <>
                                {hasBirthdayMarker && (
                                  <div
                                    className="scheduler-marker-frame scheduler-marker-frame--birthday"
                                    style={{ zIndex: Z_LAYERS.marker + 1 }}
                                  >
                                    <span className="scheduler-marker-frame__badge scheduler-marker-frame__badge--birthday">
                                      🎂
                                    </span>
                                  </div>
                                )}
                                {hasFirstDayMarker && (
                                  <div
                                    className="scheduler-marker-frame scheduler-marker-frame--first-day"
                                    style={{ zIndex: Z_LAYERS.marker }}
                                  >
                                    <span className="scheduler-marker-frame__badge scheduler-marker-frame__badge--first-day">
                                      {markerYearValue ?? 0}
                                    </span>
                                  </div>
                                )}
                              </>
                            )}
                            {/* Only show individual circles if not part of a consecutive group and not weekend */}
                            {status && !isPartOfGroup && !day.isWeekend && (
                              <div
                                className="w-7 h-7 rounded-full flex items-center justify-center text-xs text-white"
                                style={{
                                  backgroundColor: getStatusColor(status),
                                  zIndex: Z_LAYERS.status
                                }}
                                title={statusLabel}
                              >
                                {statusDefinition?.emoji}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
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
