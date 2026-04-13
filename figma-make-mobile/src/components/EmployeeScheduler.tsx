import {
  useState,
  useRef,
  useEffect,
  useCallback,
  useMemo,
  useLayoutEffect,
  type ChangeEvent as ReactChangeEvent,
  type MouseEvent as ReactMouseEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { Button } from './ui/button';
import { ReportFilterModal } from './ReportFilterModal';

import { useBootstrapTenant } from '../../../hooks/useBootstrapTenant';
import { getSupabaseClient } from '../../../lib/supabaseClient';
import { useAuth } from '../../../contexts/AuthContext';

import {
  CALENDAR_CELL_WIDTH,
  REPORT_FILTER_STORAGE_PREFIX,
  STATUS_CIRCLE_SIZE,
  STATUS_HORIZONTAL_INSET,
  TAG_CELL_SIZE,
  TAG_CELL_STRIDE,
  TAG_ITEM_DIAMETER,
  TAG_ITEM_INSET,
  TAG_LABEL_TOP_OFFSET,
  Z_LAYERS,
  emojiPalette,
  getEmptyTagIdForType,
  statusColorOptions,
  type MarkerType,
  type TagFilterSelection,
} from './employee-scheduler/constants';
import { generateCalendarDays, toCalendarDayKey, type CalendarDay } from './employee-scheduler/calendar';
import { normalizeDate, parseNullableDate, toMonthDayKey, formatDateInput, isSameCalendarDay } from './employee-scheduler/dateUtils';
import { buildConsecutiveStatusGroups, buildVerticalTagGroups } from './employee-scheduler/grouping';
import { ReportsSummary } from './employee-scheduler/ReportsSummary';
import { SchedulerEditStatusesModal } from './employee-scheduler/SchedulerEditStatusesModal';
import { SchedulerHeaderModals } from './employee-scheduler/SchedulerHeaderModals';
import { SchedulerStateScreen } from './employee-scheduler/SchedulerStateScreen';
import { SchedulerMainTable } from './employee-scheduler/SchedulerMainTable';
import { SchedulerToolbar } from './employee-scheduler/SchedulerToolbar';
import { TagAssignmentPopover } from './employee-scheduler/TagAssignmentPopover';
import type {
  EmployeeMarkerEntry,
  MonthSegment,
  ScheduleMatrix,
  StatusDefinition,
} from './employee-scheduler/schedulerTypes';


export function EmployeeScheduler() {
  const { user } = useAuth();
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isManageAccessOpen, setIsManageAccessOpen] = useState(false);
  const {
    loading: tenantLoading,
    error: tenantError,
    employees,
    statuses,
    daysOff,
    companyId,
    companies,
    tagTypes,
    tags,
    employeeTags,
    setCompanyId,
    createCompany,
    setEmployees,
    setStatuses,
    setTagTypes,
    setTags,
    setEmployeeTags,
  } = useBootstrapTenant();

  const activeCompany = useMemo(
    () => companies.find(company => company.id === companyId) ?? null,
    [companies, companyId],
  );

  const allStatusDefinitions = useMemo<StatusDefinition[]>(
    () =>
      statuses.map(status => ({
        id: status.id,
        label: status.name,
        emoji: status.emoji ?? '',
        color: status.color,
        deletedAt: status.deleted_at ?? null,
      })),
    [statuses]
  );

  const tagStatusDefinitions = useMemo<StatusDefinition[]>(
    () =>
      tags.map(tag => ({
        id: tag.id,
        label: tag.name,
        emoji: '',
        color: tag.color,
      })),
    [tags]
  );

  const paletteStatuses = useMemo<StatusDefinition[]>(
    () => allStatusDefinitions.filter(status => !status.deletedAt),
    [allStatusDefinitions]
  );

  const statusTypes = useMemo(
    () => [
      ...allStatusDefinitions.map(status => ({
        id: status.id,
        label: status.label,
        emoji: status.emoji,
        color: status.color,
      })),
      ...tagStatusDefinitions,
    ],
    [allStatusDefinitions, tagStatusDefinitions]
  );

  const calendarDays = useMemo(() => generateCalendarDays(), []);
  const calendarDayLookup = useMemo(() => {
    const map = new Map<string, { day: CalendarDay; index: number }>();
    calendarDays.forEach((day, index) => {
      map.set(day.key, { day, index });
    });
    return map;
  }, [calendarDays]);

  const employeeLookup = useMemo(() => {
    const map = new Map<string, (typeof employees)[number]>();

    employees.forEach(employee => {
      map.set(employee.id, employee);
    });

    return map;
  }, [employees]);

  const tagTypeLookup = useMemo(() => {
    const map = new Map<string, (typeof tagTypes)[number]>();

    tagTypes.forEach(tagType => {
      map.set(tagType.id, tagType);
    });

    return map;
  }, [tagTypes]);

  const tagColumns = useMemo(() => tagTypes.map(tagType => tagType.id), [tagTypes]);

  const tagsById = useMemo(() => {
    const map = new Map<string, (typeof tags)[number]>();

    tags.forEach(tag => {
      map.set(tag.id, tag);
    });

    return map;
  }, [tags]);

  const tagsByTypeId = useMemo(() => {
    const map = new Map<string, Array<(typeof tags)[number]>>();

    tags.forEach(tag => {
      const existing = map.get(tag.tag_type_id) ?? [];
      map.set(tag.tag_type_id, [...existing, tag]);
    });

    return map;
  }, [tags]);

  const filterTagsByTypeId = useMemo(() => {
    const map = new Map<string, Array<(typeof tags)[number]>>();

    tagTypes.forEach(tagType => {
      const tagsForType = tagsByTypeId.get(tagType.id) ?? [];
      const emptyTagId = getEmptyTagIdForType(tagType.id);
      const emptyTag = {
        id: emptyTagId,
        tag_type_id: tagType.id,
        name: 'Empty',
        color: '#d1d5db',
        created_at: '',
        company_id: (tagType as { company_id?: string }).company_id ?? null,
      } as (typeof tags)[number];

      map.set(tagType.id, [...tagsForType, emptyTag]);
    });

    return map;
  }, [tagTypes, tagsByTypeId]);

  const employeeTagsByType = useMemo(() => {
    const map: Record<string, Record<string, string>> = {};

    employeeTags.forEach(entry => {
      if (!map[entry.employee_id]) {
        map[entry.employee_id] = {};
      }

      map[entry.employee_id][entry.tag_type_id] = entry.tag_id;
    });

    return map;
  }, [employeeTags]);

  const calendarMonthDayLookup = useMemo(() => {
    const map = new Map<string, string[]>();

    calendarDays.forEach(day => {
      const key = `${day.month}-${day.dayNumber}`;
      const existing = map.get(key) ?? [];

      existing.push(day.key);
      map.set(key, existing);
    });

    return map;
  }, [calendarDays]);

  const employeeMarkers = useMemo(() => {
    const markers = new Map<string, EmployeeMarkerEntry>();

    employees.forEach(employee => {
      const birthdayDate = parseNullableDate(employee.birthday);
      const firstDayDate = parseNullableDate(employee.first_day);
      const markerEntry = {
        birthday: new Set<string>(),
        firstDay: new Set<string>(),
        firstDayStart: firstDayDate,
      };

      if (birthdayDate) {
        const birthdayKeys = calendarMonthDayLookup.get(toMonthDayKey(birthdayDate));
        birthdayKeys?.forEach(key => markerEntry.birthday.add(key));
      }

      if (firstDayDate) {
        const firstDayKeys = calendarMonthDayLookup.get(toMonthDayKey(firstDayDate));

        firstDayKeys?.forEach(dayKey => {
          const entry = calendarDayLookup.get(dayKey);

          if (!entry) {
            return;
          }

          const calendarDate = normalizeDate(entry.day.date);

          if (entry.day.year > firstDayDate.getFullYear() || calendarDate >= firstDayDate) {
            markerEntry.firstDay.add(dayKey);
          }
        });
      }

      markers.set(employee.id, markerEntry);
    });

    return markers;
  }, [calendarDayLookup, calendarMonthDayLookup, employees]);

  const supabaseClient = useMemo(() => getSupabaseClient(), []);
  const handleCreateCompany = useCallback(async () => {
    if (!user) {
      alert('Sign in to create a company.');
      return;
    }

    const name = prompt('Company name', 'New Company');
    if (!name) {
      return;
    }

    const { error } = await createCompany(name);
    if (error) {
      alert(error);
    }
  }, [createCompany, user]);

  const formatDayKeyToIsoDate = useCallback(
    (dayKey: string) => {
      const entry = calendarDayLookup.get(dayKey);

      if (!entry) {
        return null;
      }

      const month = `${entry.day.month + 1}`.padStart(2, '0');
      const dayOfMonth = `${entry.day.dayNumber}`.padStart(2, '0');

      return `${entry.day.year}-${month}-${dayOfMonth}`;
    },
    [calendarDayLookup]
  );

  const persistDayOff = useCallback(
    async ({
      employeeId,
      dayKey,
      statusId,
    }: {
      employeeId: string;
      dayKey: string;
      statusId: string | null;
    }) => {
      if (!companyId) {
        return;
      }

      const isoDate = formatDayKeyToIsoDate(dayKey);

      if (!isoDate) {
        return;
      }

      try {
        if (statusId) {
          await supabaseClient
            .from('days_off')
            .upsert(
              {
                company_id: companyId,
                employee_id: employeeId,
                date: isoDate,
                status_id: statusId,
              },
              { onConflict: 'employee_id,date' }
            );
          return;
        }

        await supabaseClient
          .from('days_off')
          .delete()
          .match({ company_id: companyId, employee_id: employeeId, date: isoDate });
      } catch (error) {
        console.error('Failed to persist day off change', error);
      }
    },
    [companyId, formatDayKeyToIsoDate, supabaseClient]
  );

  const monthSegments = useMemo(() => {
    const segments: MonthSegment[] = [];

    let currentKey: string | null = null;

    calendarDays.forEach((day, index) => {
      const key = `${day.monthLabel}’${day.shortYear}`;

      if (currentKey !== key) {
        segments.push({
          key,
          label: key,
          startIndex: index,
          dayCount: 1
        });
        currentKey = key;
        return;
      }

      const last = segments[segments.length - 1];
      last.dayCount += 1;
    });

    return segments;
  }, [calendarDays]);

  const calendarPixelWidth = useMemo(
    () => calendarDays.length * CALENDAR_CELL_WIDTH,
    [calendarDays]
  );

  const [scheduleData, setScheduleDataState] = useState<ScheduleMatrix>({});
  const scheduleDataRef = useRef<ScheduleMatrix>({});
  const setScheduleData = useCallback(
    (updater: ScheduleMatrix | ((prev: ScheduleMatrix) => ScheduleMatrix)) => {
      setScheduleDataState(prev => {
        const next =
          typeof updater === 'function'
            ? (updater as (prev: ScheduleMatrix) => ScheduleMatrix)(prev)
            : updater;

        scheduleDataRef.current = next;

        return next;
      });
    },
    [setScheduleDataState]
  );
  const [tagData, setTagDataState] = useState<Record<string, Record<string, string | null>>>({});
  const tagDataRef = useRef<Record<string, Record<string, string | null>>>({});
  const setTagData = useCallback(
    (
      updater:
        | Record<string, Record<string, string | null>>
        | ((prev: Record<string, Record<string, string | null>>) => Record<string, Record<string, string | null>>)
    ) => {
      setTagDataState(prev => {
        const next =
          typeof updater === 'function'
            ? (updater as (prev: Record<string, Record<string, string | null>>) => Record<string, Record<string, string | null>>)(prev)
            : updater;

        tagDataRef.current = next;

        return next;
      });
    },
    []
  );
  const [selectedEmployee, setSelectedEmployee] = useState<string | null>(null);
  const [hoveredEmployee, setHoveredEmployee] = useState<string | null>(null);
  const [editingEmployeeId, setEditingEmployeeId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [pendingEmployeeId, setPendingEmployeeId] = useState<string | null>(null);
  const editingInputRef = useRef<HTMLInputElement | null>(null);
  const [isAddingEmployee, setIsAddingEmployee] = useState(false);
  const [newEmployeeName, setNewEmployeeName] = useState('');
  const [isCreatingEmployee, setIsCreatingEmployee] = useState(false);
  const newEmployeeInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<string | null>(null);
  const [selectedMarker, setSelectedMarker] = useState<MarkerType | null>(null);
  const [isAddStatusOpen, setIsAddStatusOpen] = useState(false);
  const addStatusButtonRef = useRef<HTMLButtonElement | null>(null);
  const [addStatusPosition, setAddStatusPosition] = useState<{
    top: number;
    left: number;
    width: number;
  } | null>(null);
  const [isEditStatusesOpen, setIsEditStatusesOpen] = useState(false);
  const [selectedEditStatusId, setSelectedEditStatusId] = useState<string | null>(null);
  const [editStatusName, setEditStatusName] = useState('');
  const [editStatusColor, setEditStatusColor] = useState(statusColorOptions[0]);
  const [editStatusEmoji, setEditStatusEmoji] = useState(emojiPalette[0].value);
  const [editStatusDeletedAt, setEditStatusDeletedAt] = useState<string | null>(null);
  const colorPickerButtonRef = useRef<HTMLButtonElement | null>(null);
  const emojiPickerButtonRef = useRef<HTMLButtonElement | null>(null);
  const editColorPickerButtonRef = useRef<HTMLButtonElement | null>(null);
  const editEmojiPickerButtonRef = useRef<HTMLButtonElement | null>(null);
  const [newStatusName, setNewStatusName] = useState('');
  const [newStatusColor, setNewStatusColor] = useState(statusColorOptions[0]);
  const [newStatusEmoji, setNewStatusEmoji] = useState(emojiPalette[0].value);
  const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
  const [isEmojiPickerOpen, setIsEmojiPickerOpen] = useState(false);
  const [isEditColorPickerOpen, setIsEditColorPickerOpen] = useState(false);
  const [isEditEmojiPickerOpen, setIsEditEmojiPickerOpen] = useState(false);
  const colorPopoverRef = useRef<HTMLDivElement | null>(null);
  const emojiPopoverRef = useRef<HTMLDivElement | null>(null);
  const editColorPopoverRef = useRef<HTMLDivElement | null>(null);
  const editEmojiPopoverRef = useRef<HTMLDivElement | null>(null);
  const [colorPopoverPosition, setColorPopoverPosition] = useState<{ top: number; left: number } | null>(null);
  const [emojiPopoverPosition, setEmojiPopoverPosition] = useState<{ top: number; left: number } | null>(null);
  const [editColorPopoverPosition, setEditColorPopoverPosition] = useState<{ top: number; left: number } | null>(null);
  const [editEmojiPopoverPosition, setEditEmojiPopoverPosition] = useState<{ top: number; left: number } | null>(null);
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [isSavingEditStatus, setIsSavingEditStatus] = useState(false);
  const [statusFormError, setStatusFormError] = useState<string | null>(null);
  const [editStatusFormError, setEditStatusFormError] = useState<string | null>(null);
  const selectedEmojiOptions = useMemo(() => emojiPalette.map(entry => entry.value), []);
  const [isTagPopoverOpen, setIsTagPopoverOpen] = useState(false);
  const [tagPopoverPosition, setTagPopoverPosition] = useState<{ top: number; left: number; width: number } | null>(null);
  const [tagPopoverTarget, setTagPopoverTarget] = useState<{ employeeId: string; tagTypeId: string } | null>(null);
  const [tagPopoverError, setTagPopoverError] = useState<string | null>(null);
  const [tagPopoverLoading, setTagPopoverLoading] = useState(false);
  const [newTagName, setNewTagName] = useState('');
  const [newTagColor, setNewTagColor] = useState(statusColorOptions[0]);
  const newTagColorButtonRef = useRef<HTMLButtonElement | null>(null);
  const newTagColorPopoverRef = useRef<HTMLDivElement | null>(null);
  const [newTagColorPopoverPosition, setNewTagColorPopoverPosition] = useState<{ top: number; left: number } | null>(null);
  const [isNewTagColorPickerOpen, setIsNewTagColorPickerOpen] = useState(false);
  const tagPopoverRef = useRef<HTMLDivElement | null>(null);
  const tagPopoverAnchorRef = useRef<HTMLElement | null>(null);
  const [selectedTagTypeId, setSelectedTagTypeId] = useState<string | null>(null);
  const [isAddingTagType, setIsAddingTagType] = useState(false);
  const [newTagTypeName, setNewTagTypeName] = useState('');
  const [editTagTypeName, setEditTagTypeName] = useState('');
  const [isRenamingTagType, setIsRenamingTagType] = useState(false);
  const [tagTypeFormError, setTagTypeFormError] = useState<string | null>(null);
  const [isSavingTagType, setIsSavingTagType] = useState(false);
  const [tagDrafts, setTagDrafts] = useState<Record<string, { name: string; color: string }>>({});
  const prevSelectedTagTypeIdRef = useRef<string | null>(null);
  const [tagFormError, setTagFormError] = useState<string | null>(null);
  const [tagSavingId, setTagSavingId] = useState<string | null>(null);
  const [tagDeletingId, setTagDeletingId] = useState<string | null>(null);
  const [newTagRowName, setNewTagRowName] = useState('');
  const [newTagRowColor, setNewTagRowColor] = useState(statusColorOptions[0]);
  const [tagColorPicker, setTagColorPicker] = useState<{
    targetId: string;
    position: { top: number; left: number };
  } | null>(null);
  const tagColorPopoverRef = useRef<HTMLDivElement | null>(null);
  const tagColorAnchorRef = useRef<HTMLElement | null>(null);
  const [selectedTool, setSelectedTool] = useState<string>('brush');
  const [rollerHoverGroup, setRollerHoverGroup] = useState<string[] | null>(null);
  const [selectedSortColumn, setSelectedSortColumn] = useState<string | null>(null);
  const [tableScale] = useState<string>('100');
  const [isReportFilterOpen, setIsReportFilterOpen] = useState(false);
  const [reportTagFilters, setReportTagFilters] = useState<TagFilterSelection>({});
  const reportFilterHydratedRef = useRef(false);
  const reportFilterTagIdsRef = useRef<Record<string, string[]>>({});
  const reportFilterStorageKey = useMemo(
    () => `${REPORT_FILTER_STORAGE_PREFIX}-${companyId ?? 'global'}`,
    [companyId]
  );
  const [reportStartDate, setReportStartDate] = useState<string>('2025-01-01');
  const [reportEndDate, setReportEndDate] = useState<string>('2026-12-31');
  const [isMouseDown, setIsMouseDown] = useState<boolean>(false);
  const [tableScaledHeight, setTableScaledHeight] = useState<number | null>(null);
  const [tableViewportMaxHeight, setTableViewportMaxHeight] = useState<number | null>(null);
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);
  const [todayDayKey, setTodayDayKey] = useState<string | null>(null);
  const rollerTargetGroupRef = useRef<string[] | null>(null);

  const getTagNameForEmployee = useCallback(
    (employeeId: string, tagTypeId: string) => {
      const tagId = tagData[employeeId]?.[tagTypeId];

      if (!tagId) {
        return null;
      }

      const tag = tagsById.get(tagId);
      return tag?.name ?? null;
    },
    [tagData, tagsById]
  );

  const sortQueue = useMemo(() => {
    if (!selectedSortColumn) {
      return [] as string[];
    }

    return [selectedSortColumn, ...tagColumns.filter(column => column !== selectedSortColumn)];
  }, [selectedSortColumn, tagColumns]);

  const sortedEmployees = useMemo(() => {
    const toTimestamp = (value: string | null | undefined) => {
      if (!value) {
        return 0;
      }

      const time = new Date(value).getTime();
      return Number.isNaN(time) ? 0 : time;
    };

    return [...employees].sort((a, b) => {
      for (const tagTypeId of sortQueue) {
        const aTag = getTagNameForEmployee(a.id, tagTypeId);
        const bTag = getTagNameForEmployee(b.id, tagTypeId);

        const aHasTag = Boolean(aTag);
        const bHasTag = Boolean(bTag);

        if (aHasTag && !bHasTag) {
          return -1;
        }

        if (!aHasTag && bHasTag) {
          return 1;
        }

        if (aTag && bTag) {
          const compare = aTag.localeCompare(bTag, undefined, { sensitivity: 'base' });
          if (compare !== 0) {
            return compare;
          }

          const aTagId = tagData[a.id]?.[tagTypeId];
          const bTagId = tagData[b.id]?.[tagTypeId];
          const aMeta = aTagId ? tagsById.get(aTagId) : null;
          const bMeta = bTagId ? tagsById.get(bTagId) : null;

          const aTagCreatedAt = aMeta?.created_at ?? null;
          const bTagCreatedAt = bMeta?.created_at ?? null;
          const createdDiff = toTimestamp(aTagCreatedAt) - toTimestamp(bTagCreatedAt);

          if (createdDiff !== 0) {
            return createdDiff;
          }

          if (aTagId && bTagId && aTagId !== bTagId) {
            return aTagId.localeCompare(bTagId, undefined, { sensitivity: 'base' });
          }
        }
      }

      const createdAtDiff = toTimestamp(a.created_at) - toTimestamp(b.created_at);
      if (createdAtDiff !== 0) {
        return createdAtDiff;
      }

      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
    });
  }, [employees, getTagNameForEmployee, sortQueue, tagData, tagsById]);

  const isReportFilterDirty = useMemo(() => {
    return tagTypes.some(tagType => {
      const tagsForType = filterTagsByTypeId.get(tagType.id) ?? [];

      if (tagsForType.length === 0) {
        return false;
      }

      const selected = reportTagFilters[tagType.id];

      if (!selected) {
        return false;
      }

      return selected.size !== tagsForType.length;
    });
  }, [filterTagsByTypeId, reportTagFilters, tagTypes]);

  const filteredEmployees = useMemo(() => {
    if (tagTypes.length === 0) {
      return sortedEmployees;
    }

    return sortedEmployees.filter(employee =>
      tagTypes.every(tagType => {
        const tagsForType = filterTagsByTypeId.get(tagType.id) ?? [];

        if (tagsForType.length === 0) {
          return true;
        }

        const selected =
          reportTagFilters[tagType.id] ?? new Set(tagsForType.map(tag => tag.id));

        if (selected.size === 0) {
          return false;
        }

        const employeeTagId =
          tagData[employee.id]?.[tagType.id] ??
          employeeTagsByType[employee.id]?.[tagType.id] ??
          null;

        if (!employeeTagId) {
          return selected.has(getEmptyTagIdForType(tagType.id));
        }

        return selected.has(employeeTagId);
      })
    );
  }, [employeeTagsByType, filterTagsByTypeId, reportTagFilters, sortedEmployees, tagData, tagTypes]);

  const computeEmployeeReportStats = useCallback(
    (employee: (typeof employees)[number]) => {
      let workdays = 0;
      let weekends = 0;
      const statusCounts: Record<string, number> = {};
      paletteStatuses.forEach(status => {
        statusCounts[status.id] = 0;
      });

      const startDate = normalizeDate(new Date(reportStartDate));
      const endDate = normalizeDate(new Date(reportEndDate));
      endDate.setHours(23, 59, 59, 999);
      const employmentStart = parseNullableDate(employee.first_day);

      calendarDays.forEach(day => {
        const dayDate = normalizeDate(day.date);

        if (dayDate < startDate || dayDate > endDate) {
          return;
        }

        if (employmentStart && dayDate < employmentStart) {
          return;
        }

        if (day.isWeekend) {
          weekends++;
          return;
        }

        workdays++;
        const status = scheduleData[employee.id]?.[day.key];
        if (status && statusCounts.hasOwnProperty(status)) {
          statusCounts[status]++;
        }
      });

      return { workdays, weekends, statusCounts };
    },
    [calendarDays, paletteStatuses, reportEndDate, reportStartDate, scheduleData]
  );

  const handleExportReports = useCallback(() => {
    if (filteredEmployees.length === 0 || paletteStatuses.length === 0) {
      return;
    }

    const header = ['Team Members', 'Workdays', 'Weekends', ...paletteStatuses.map(status => status.label)];

    const escapeCell = (value: string | number) => {
      const stringValue = String(value ?? '');
      if (/[",\n]/.test(stringValue)) {
        return `"${stringValue.replace(/"/g, '""')}"`;
      }
      return stringValue;
    };

    const rows = filteredEmployees.map(employee => {
      const { workdays, weekends, statusCounts } = computeEmployeeReportStats(employee);
      const cells = [
        employee.name,
        workdays,
        weekends,
        ...paletteStatuses.map(status => statusCounts[status.id] ?? 0),
      ];
      return cells.map(escapeCell).join(',');
    });

    const csvContent = [header.map(escapeCell).join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `reports-summary-${new Date().toISOString()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    setIsReportFilterOpen(false);
  }, [computeEmployeeReportStats, filteredEmployees, paletteStatuses]);

  const getRollerGroupForEmployee = useCallback(
    (employeeId: string) => {
      if (!selectedSortColumn) {
        return null;
      }

      const tagId = tagData[employeeId]?.[selectedSortColumn];

      if (!tagId) {
        return null;
      }

      const employeeIds = filteredEmployees
        .filter(emp => tagData[emp.id]?.[selectedSortColumn] === tagId)
        .map(emp => emp.id);

      if (employeeIds.length === 0) {
        return null;
      }

      return { tagId, employeeIds };
    },
    [filteredEmployees, selectedSortColumn, tagData]
  );

  const clampPosition = useCallback((value: number, min: number, max: number) => {
    if (Number.isNaN(value)) {
      return min;
    }
    return Math.min(Math.max(value, min), max);
  }, []);

  const handleToggleTagFilterChip = useCallback(
    (tagTypeId: string, tagId: string) => {
      setReportTagFilters(prev => {
        const tagsForType = filterTagsByTypeId.get(tagTypeId) ?? [];
        const defaultSelection = new Set(tagsForType.map(tag => tag.id));
        const currentSelection = prev[tagTypeId] ?? defaultSelection;
        const nextSelection = new Set(currentSelection);

        if (nextSelection.has(tagId)) {
          nextSelection.delete(tagId);
        } else {
          nextSelection.add(tagId);
        }

        return { ...prev, [tagTypeId]: nextSelection };
      });
    },
    [filterTagsByTypeId]
  );

  const handleSelectAllTagsForType = useCallback(
    (tagTypeId: string) => {
      const tagsForType = filterTagsByTypeId.get(tagTypeId) ?? [];
      setReportTagFilters(prev => ({
        ...prev,
        [tagTypeId]: new Set(tagsForType.map(tag => tag.id)),
      }));
    },
    [filterTagsByTypeId]
  );

  const handleDisableAllTagsForType = useCallback((tagTypeId: string) => {
    setReportTagFilters(prev => ({
      ...prev,
      [tagTypeId]: new Set(),
    }));
  }, []);

  const closeTagColorPicker = useCallback(() => {
    setTagColorPicker(null);
    tagColorAnchorRef.current = null;
  }, []);

  const openTagColorPicker = useCallback(
    (targetId: string, anchor: HTMLElement) => {
      if (typeof window === 'undefined') {
        return;
      }

      const rect = anchor.getBoundingClientRect();
      const width = 240;
      const top = rect.bottom + 8;
      const left = clampPosition(rect.left + rect.width / 2 - width / 2, 8, Math.max(8, window.innerWidth - width - 8));

      tagColorAnchorRef.current = anchor;
      setTagColorPicker({
        targetId,
        position: { top, left },
      });
    },
    [clampPosition]
  );

  useEffect(() => {
    if (selectedTagTypeId && tagTypes.some(tagType => tagType.id === selectedTagTypeId)) {
      return;
    }

    if (tagTypes.length > 0) {
      const nextId = tagTypes[0].id;
      setSelectedTagTypeId(nextId);
      setEditTagTypeName(tagTypes[0].name);
      setIsRenamingTagType(false);
      return;
    }

    setSelectedTagTypeId(null);
    setEditTagTypeName('');
    setIsRenamingTagType(false);
  }, [selectedTagTypeId, tagTypes]);

  useEffect(() => {
    const activeTags = tags.filter(tag => tag.tag_type_id === selectedTagTypeId);
    const isTagTypeChanged = prevSelectedTagTypeIdRef.current !== selectedTagTypeId;
    prevSelectedTagTypeIdRef.current = selectedTagTypeId ?? null;

    setTagDrafts(prev => {
      const nextDrafts: Record<string, { name: string; color: string }> = {};

      activeTags.forEach(tag => {
        const existing = prev[tag.id];
        nextDrafts[tag.id] = existing ?? { name: tag.name, color: tag.color };
      });

      return nextDrafts;
    });

    if (isTagTypeChanged) {
      setNewTagRowName('');
      setNewTagRowColor(statusColorOptions[0]);
      setTagSavingId(null);
      setTagDeletingId(null);
    }

    setTagFormError(null);
    setTagColorPicker(null);

    const activeTagType = tagTypes.find(tagType => tagType.id === selectedTagTypeId);
    setEditTagTypeName(activeTagType?.name ?? '');
    setIsRenamingTagType(false);
  }, [selectedTagTypeId, statusColorOptions, tagTypes, tags]);

  useEffect(() => {
    if (selectedSortColumn || tagColumns.length === 0) {
      return;
    }

    setSelectedSortColumn(tagColumns[0]);
  }, [selectedSortColumn, tagColumns]);

  const closeTagPopover = useCallback(() => {
    setIsTagPopoverOpen(false);
    setTagPopoverTarget(null);
    setTagPopoverPosition(null);
    setTagPopoverError(null);
    setTagPopoverLoading(false);
    setIsNewTagColorPickerOpen(false);
    setNewTagColorPopoverPosition(null);
  }, []);

  const openTagPopover = useCallback(
    (anchor: HTMLElement, target: { employeeId: string; tagTypeId: string }) => {
      if (typeof window === 'undefined') {
        return;
      }

      tagPopoverAnchorRef.current = anchor;
      setTagPopoverTarget(target);
      setIsTagPopoverOpen(true);
      setTagPopoverError(null);
      setNewTagName('');

      const width = 260;
      const spacing = 8;
      const anchorRect = anchor.getBoundingClientRect();
      const left = clampPosition(
        anchorRect.left + anchorRect.width / 2 - width / 2 + 32,
        12,
        Math.max(12, window.innerWidth - width - 12)
      );
      const top = anchorRect.bottom + spacing;
      setTagPopoverPosition({ top, left, width });
    },
    [clampPosition]
  );

  const closeColorPopover = useCallback(() => {
    setIsColorPickerOpen(false);
    setColorPopoverPosition(null);
    requestAnimationFrame(() => {
      colorPickerButtonRef.current?.focus();
    });
  }, []);

  const closeEmojiPopover = useCallback(() => {
    setIsEmojiPickerOpen(false);
    setEmojiPopoverPosition(null);
    requestAnimationFrame(() => {
      emojiPickerButtonRef.current?.focus();
    });
  }, []);

  const closeEditColorPopover = useCallback(() => {
    setIsEditColorPickerOpen(false);
    setEditColorPopoverPosition(null);
    requestAnimationFrame(() => {
      editColorPickerButtonRef.current?.focus();
    });
  }, []);

  const closeEditEmojiPopover = useCallback(() => {
    setIsEditEmojiPickerOpen(false);
    setEditEmojiPopoverPosition(null);
    requestAnimationFrame(() => {
      editEmojiPickerButtonRef.current?.focus();
    });
  }, []);

  const updatePopoverPosition = useCallback(
    (
      anchor: DOMRect | null,
      popover: DOMRect | null,
      setPosition: (position: { top: number; left: number } | null) => void
    ) => {
      if (!anchor || !popover || typeof window === 'undefined') {
        return;
      }

      const spacing = 8;
      const viewportWidth = window.innerWidth;
      const viewportHeight = window.innerHeight;

      let left = anchor.left + anchor.width / 2 - popover.width / 2;
      left = clampPosition(left, 12, Math.max(12, viewportWidth - popover.width - 12));

      let top = anchor.top - popover.height - spacing;

      if (top < 12) {
        top = anchor.bottom + spacing;
      }

      top = clampPosition(top, 12, Math.max(12, viewportHeight - popover.height - 12));

      setPosition({ top, left });
    },
    [clampPosition]
  );

  const updateColorPopoverPosition = useCallback(() => {
    if (!isColorPickerOpen) {
      return;
    }
    updatePopoverPosition(
      colorPickerButtonRef.current?.getBoundingClientRect() ?? null,
      colorPopoverRef.current?.getBoundingClientRect() ?? null,
      setColorPopoverPosition
    );
  }, [isColorPickerOpen, updatePopoverPosition]);

  const updateEmojiPopoverPosition = useCallback(() => {
    if (!isEmojiPickerOpen) {
      return;
    }
    updatePopoverPosition(
      emojiPickerButtonRef.current?.getBoundingClientRect() ?? null,
      emojiPopoverRef.current?.getBoundingClientRect() ?? null,
      setEmojiPopoverPosition
    );
  }, [isEmojiPickerOpen, updatePopoverPosition]);

  const updateEditColorPopoverPosition = useCallback(() => {
    if (!isEditColorPickerOpen) {
      return;
    }
    updatePopoverPosition(
      editColorPickerButtonRef.current?.getBoundingClientRect() ?? null,
      editColorPopoverRef.current?.getBoundingClientRect() ?? null,
      setEditColorPopoverPosition
    );
  }, [isEditColorPickerOpen, updatePopoverPosition]);

  const updateEditEmojiPopoverPosition = useCallback(() => {
    if (!isEditEmojiPickerOpen) {
      return;
    }
    updatePopoverPosition(
      editEmojiPickerButtonRef.current?.getBoundingClientRect() ?? null,
      editEmojiPopoverRef.current?.getBoundingClientRect() ?? null,
      setEditEmojiPopoverPosition
    );
  }, [isEditEmojiPickerOpen, updatePopoverPosition]);

  const primeColorPopoverPosition = useCallback(() => {
    const anchor = colorPickerButtonRef.current?.getBoundingClientRect();
    if (!anchor) {
      return null;
    }
    return { top: anchor.bottom + 8, left: anchor.left };
  }, []);

  const primeEmojiPopoverPosition = useCallback(() => {
    const anchor = emojiPickerButtonRef.current?.getBoundingClientRect();
    if (!anchor) {
      return null;
    }
    return { top: anchor.bottom + 8, left: anchor.left };
  }, []);

  const primeEditColorPopoverPosition = useCallback(() => {
    const anchor = editColorPickerButtonRef.current?.getBoundingClientRect();
    if (!anchor) {
      return null;
    }
    return { top: anchor.bottom + 8, left: anchor.left };
  }, []);

  const primeEditEmojiPopoverPosition = useCallback(() => {
    const anchor = editEmojiPickerButtonRef.current?.getBoundingClientRect();
    if (!anchor) {
      return null;
    }
    return { top: anchor.bottom + 8, left: anchor.left };
  }, []);

  const primeNewTagColorPopoverPosition = useCallback(() => {
    const anchor = newTagColorButtonRef.current?.getBoundingClientRect();
    if (!anchor) {
      return null;
    }
    return { top: anchor.bottom + 8, left: anchor.left };
  }, []);

  const handleToggleColorPopover = useCallback(() => {
    setIsColorPickerOpen(open => {
      const next = !open;
      if (next) {
        setIsEmojiPickerOpen(false);
        const initialPosition = primeColorPopoverPosition();
        if (initialPosition) {
          setColorPopoverPosition(initialPosition);
        }
      } else {
        setColorPopoverPosition(null);
      }
      return next;
    });
  }, [primeColorPopoverPosition]);

  const handleToggleEmojiPopover = useCallback(() => {
    setIsEmojiPickerOpen(open => {
      const next = !open;
      if (next) {
        setIsColorPickerOpen(false);
        const initialPosition = primeEmojiPopoverPosition();
        if (initialPosition) {
          setEmojiPopoverPosition(initialPosition);
        }
      } else {
        setEmojiPopoverPosition(null);
      }
      return next;
    });
  }, [primeEmojiPopoverPosition]);

  const handleToggleEditColorPopover = useCallback(() => {
    setIsEditColorPickerOpen(open => {
      const next = !open;
      if (next) {
        setIsEditEmojiPickerOpen(false);
        const initialPosition = primeEditColorPopoverPosition();
        if (initialPosition) {
          setEditColorPopoverPosition(initialPosition);
        }
      } else {
        setEditColorPopoverPosition(null);
      }
      return next;
    });
  }, [primeEditColorPopoverPosition]);

  const handleToggleEditEmojiPopover = useCallback(() => {
    setIsEditEmojiPickerOpen(open => {
      const next = !open;
      if (next) {
        setIsEditColorPickerOpen(false);
        const initialPosition = primeEditEmojiPopoverPosition();
        if (initialPosition) {
          setEditEmojiPopoverPosition(initialPosition);
        }
      } else {
        setEditEmojiPopoverPosition(null);
      }
      return next;
    });
  }, [primeEditEmojiPopoverPosition]);

  const handleToggleNewTagColorPopover = useCallback(() => {
    setIsNewTagColorPickerOpen(open => {
      const next = !open;
      if (next) {
        const initialPosition = primeNewTagColorPopoverPosition();
        if (initialPosition) {
          setNewTagColorPopoverPosition(initialPosition);
        }
      } else {
        setNewTagColorPopoverPosition(null);
      }
      return next;
    });
  }, [primeNewTagColorPopoverPosition]);

  useLayoutEffect(() => {
    if (!isColorPickerOpen) {
      return;
    }

    updateColorPopoverPosition();

    const handleReposition = () => {
      updateColorPopoverPosition();
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isColorPickerOpen, updateColorPopoverPosition]);

  useLayoutEffect(() => {
    if (!isEmojiPickerOpen) {
      return;
    }

    updateEmojiPopoverPosition();

    const handleReposition = () => {
      updateEmojiPopoverPosition();
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isEmojiPickerOpen, updateEmojiPopoverPosition]);

  useLayoutEffect(() => {
    if (!isEditColorPickerOpen) {
      return;
    }

    updateEditColorPopoverPosition();

    const handleReposition = () => {
      updateEditColorPopoverPosition();
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isEditColorPickerOpen, updateEditColorPopoverPosition]);

  useLayoutEffect(() => {
    if (!isEditEmojiPickerOpen) {
      return;
    }

    updateEditEmojiPopoverPosition();

    const handleReposition = () => {
      updateEditEmojiPopoverPosition();
    };

    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isEditEmojiPickerOpen, updateEditEmojiPopoverPosition]);

  useLayoutEffect(() => {
    if (!isNewTagColorPickerOpen) {
      return;
    }

    const updatePosition = () => {
      const anchor = newTagColorButtonRef.current?.getBoundingClientRect() ?? null;
      if (!anchor) {
        return;
      }
      setNewTagColorPopoverPosition({ top: anchor.bottom + 8, left: anchor.left });
    };

    updatePosition();

    const handleReposition = () => updatePosition();
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isNewTagColorPickerOpen]);

  useEffect(() => {
    if (!isColorPickerOpen) {
      return;
    }

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (colorPopoverRef.current?.contains(target) || colorPickerButtonRef.current?.contains(target)) {
        return;
      }
      closeColorPopover();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeColorPopover();
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [closeColorPopover, isColorPickerOpen]);

  useEffect(() => {
    if (!isEmojiPickerOpen) {
      return;
    }

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (emojiPopoverRef.current?.contains(target) || emojiPickerButtonRef.current?.contains(target)) {
        return;
      }
      closeEmojiPopover();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeEmojiPopover();
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [closeEmojiPopover, isEmojiPickerOpen]);

  useEffect(() => {
    if (!isNewTagColorPickerOpen) {
      return;
    }

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (newTagColorPopoverRef.current?.contains(target) || newTagColorButtonRef.current?.contains(target)) {
        return;
      }
      setIsNewTagColorPickerOpen(false);
      setNewTagColorPopoverPosition(null);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsNewTagColorPickerOpen(false);
        setNewTagColorPopoverPosition(null);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isNewTagColorPickerOpen]);

  useEffect(() => {
    if (!isEditColorPickerOpen) {
      return;
    }

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (editColorPopoverRef.current?.contains(target) || editColorPickerButtonRef.current?.contains(target)) {
        return;
      }
      closeEditColorPopover();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeEditColorPopover();
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [closeEditColorPopover, isEditColorPickerOpen]);

  useEffect(() => {
    if (!isEditEmojiPickerOpen) {
      return;
    }

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (editEmojiPopoverRef.current?.contains(target) || editEmojiPickerButtonRef.current?.contains(target)) {
        return;
      }
      closeEditEmojiPopover();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeEditEmojiPopover();
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [closeEditEmojiPopover, isEditEmojiPickerOpen]);

  useEffect(() => {
    if (!tagColorPicker) {
      return;
    }

    const handleOutsideClick = (event: MouseEvent) => {
      const target = event.target as Node | null;
      if (tagColorPopoverRef.current?.contains(target) || tagColorAnchorRef.current?.contains(target)) {
        return;
      }
      closeTagColorPicker();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeTagColorPicker();
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [closeTagColorPicker, tagColorPicker]);


  useEffect(() => {
    if (isAddingEmployee && newEmployeeInputRef.current) {
      newEmployeeInputRef.current.focus();
    }
  }, [isAddingEmployee]);

  useEffect(() => {
    if (editingEmployeeId && editingInputRef.current) {
      editingInputRef.current.focus();
      editingInputRef.current.select();
    }
  }, [editingEmployeeId]);

  useEffect(() => {
    scheduleDataRef.current = scheduleData;
  }, [scheduleData]);

  const loadStatusIntoEditForm = useCallback(
    (status: (typeof statuses)[number] | null) => {
      setEditStatusName(status?.name ?? '');
      setEditStatusColor(status?.color ?? statusColorOptions[0]);
      setEditStatusEmoji(status?.emoji ?? emojiPalette[0].value);
      setEditStatusDeletedAt(status?.deleted_at ?? null);
      setEditStatusFormError(null);
      setIsEditColorPickerOpen(false);
      setIsEditEmojiPickerOpen(false);
      setEditColorPopoverPosition(null);
      setEditEmojiPopoverPosition(null);
    },
    []
  );

  const selectedEditStatus = useMemo(
    () => statuses.find(status => status.id === selectedEditStatusId) ?? null,
    [selectedEditStatusId, statuses]
  );

  const selectedTagType = useMemo(
    () => tagTypes.find(tagType => tagType.id === selectedTagTypeId) ?? null,
    [selectedTagTypeId, tagTypes]
  );

  const activeTagTypeTags = useMemo(
    () => tags.filter(tag => tag.tag_type_id === selectedTagTypeId),
    [selectedTagTypeId, tags]
  );

  const isEditStatusDirty = useMemo(() => {
    if (!selectedEditStatus) {
      return false;
    }

    const trimmedName = editStatusName.trim();
    return (
      trimmedName !== selectedEditStatus.name ||
      editStatusColor !== selectedEditStatus.color ||
      editStatusEmoji !== (selectedEditStatus.emoji ?? '') ||
      (editStatusDeletedAt ?? null) !== (selectedEditStatus.deleted_at ?? null)
    );
  }, [editStatusColor, editStatusDeletedAt, editStatusEmoji, editStatusName, selectedEditStatus]);

  const handleOpenEditStatuses = useCallback(() => {
    setIsAddStatusOpen(false);
    setIsEditStatusesOpen(true);
    setIsColorPickerOpen(false);
    setIsEmojiPickerOpen(false);
    setStatusFormError(null);
    const initial = statuses[0] ?? null;
    setSelectedEditStatusId(initial?.id ?? null);
    loadStatusIntoEditForm(initial ?? null);
  }, [loadStatusIntoEditForm, statuses]);

  const handleCloseEditStatuses = useCallback(() => {
    setIsEditStatusesOpen(false);
    setIsEditColorPickerOpen(false);
    setIsEditEmojiPickerOpen(false);
    setEditStatusFormError(null);
    setEditColorPopoverPosition(null);
    setEditEmojiPopoverPosition(null);
    setTagDrafts({});
    setNewTagRowName('');
    setNewTagRowColor(statusColorOptions[0]);
    setTagFormError(null);
    setTagColorPicker(null);
  }, []);

  const handleSelectEditStatus = useCallback(
    (statusId: string) => {
      const target = statuses.find(item => item.id === statusId) ?? null;
      setSelectedEditStatusId(statusId);
      loadStatusIntoEditForm(target);
    },
    [loadStatusIntoEditForm, statuses]
  );

  const handleCancelEditStatus = useCallback(() => {
    if (selectedEditStatus) {
      loadStatusIntoEditForm(selectedEditStatus);
    }
  }, [loadStatusIntoEditForm, selectedEditStatus]);

  useEffect(() => {
    if (!isEditStatusesOpen) {
      return;
    }

    if (selectedEditStatusId) {
      const target = statuses.find(item => item.id === selectedEditStatusId) ?? null;
      if (target && !isEditStatusDirty) {
        loadStatusIntoEditForm(target);
      }
      return;
    }

    const first = statuses[0] ?? null;
    if (first) {
      setSelectedEditStatusId(first.id);
      loadStatusIntoEditForm(first);
    } else {
      loadStatusIntoEditForm(null);
    }
  }, [isEditStatusesOpen, isEditStatusDirty, loadStatusIntoEditForm, selectedEditStatusId, statuses]);

  const createEmployee = useCallback(
    async (name: string) => {
      if (!companyId) {
        return;
      }

      const trimmed = name.trim();

      if (!trimmed || isCreatingEmployee) {
        return;
      }

      setIsCreatingEmployee(true);

      try {
        const { data, error } = await supabaseClient
          .from('employees')
          .insert({
            company_id: companyId,
            name: trimmed,
            created_at: new Date().toISOString(),
            deleted_at: null,
          })
          .select('id, company_id, name, birthday, first_day, created_at')
          .single();

        if (error) {
          throw error;
        }

        if (data) {
          setEmployees(prev => [...prev, data]);
          setIsAddingEmployee(false);
          setNewEmployeeName('');
        }
      } catch (error) {
        console.error('Failed to create employee', error);
      } finally {
        setIsCreatingEmployee(false);
      }
    },
    [companyId, isCreatingEmployee, setEmployees, supabaseClient]
  );

  const updateEmployeeName = useCallback(
    async (employeeId: string, name: string) => {
      if (!companyId) {
        return;
      }

      const trimmed = name.trim();

      if (!trimmed) {
        return;
      }

      setPendingEmployeeId(employeeId);

      try {
        const { error } = await supabaseClient
          .from('employees')
          .update({ name: trimmed })
          .eq('company_id', companyId)
          .eq('id', employeeId);

        if (error) {
          throw error;
        }

        setEmployees(prev =>
          prev.map(employee =>
            employee.id === employeeId
              ? {
                  ...employee,
                  name: trimmed,
                }
              : employee
          )
        );
        setEditingEmployeeId(null);
        setEditingName('');
      } catch (error) {
        console.error('Failed to update employee name', error);
      } finally {
        setPendingEmployeeId(null);
      }
    },
    [companyId, setEmployees, supabaseClient]
  );

  const softDeleteEmployee = useCallback(
    async (employeeId: string) => {
      if (!companyId) {
        return;
      }

      if (pendingEmployeeId === employeeId) {
        return;
      }

      setPendingEmployeeId(employeeId);

      try {
        const { error } = await supabaseClient
          .from('employees')
          .update({ deleted_at: new Date().toISOString() })
          .eq('company_id', companyId)
          .eq('id', employeeId);

        if (error) {
          throw error;
        }

        setEmployees(prev => prev.filter(employee => employee.id !== employeeId));

        if (selectedEmployee === employeeId) {
          setSelectedEmployee(null);
        }

        if (hoveredEmployee === employeeId) {
          setHoveredEmployee(null);
        }

        if (editingEmployeeId === employeeId) {
          setEditingEmployeeId(null);
          setEditingName('');
        }
      } catch (error) {
        console.error('Failed to delete employee', error);
      } finally {
        setPendingEmployeeId(null);
      }
    },
    [
      companyId,
      editingEmployeeId,
      hoveredEmployee,
      pendingEmployeeId,
      selectedEmployee,
      setEmployees,
      supabaseClient,
    ]
  );

  const handleNewEmployeeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const trimmed = newEmployeeName.trim();

        if (!trimmed || isCreatingEmployee) {
          return;
        }

        void createEmployee(trimmed);
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        setIsAddingEmployee(false);
        setNewEmployeeName('');
      }
    },
    [createEmployee, isCreatingEmployee, newEmployeeName]
  );

  const handleEditKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>, employeeId: string) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        const trimmed = editingName.trim();

        if (!trimmed || pendingEmployeeId === employeeId) {
          return;
        }

        void updateEmployeeName(employeeId, trimmed);
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        setEditingEmployeeId(null);
        setEditingName('');
      }
    },
    [editingName, pendingEmployeeId, updateEmployeeName]
  );

  useEffect(() => {
    if (employees.length === 0) {
      setScheduleData({});
      setTagData({});
      return;
    }

    setScheduleData(prev => {
      const nextData: Record<string, Record<string, string | null>> = {};

      employees.forEach(employee => {
        const previousRow = prev[employee.id] ?? {};
        const row: Record<string, string | null> = {};

        calendarDays.forEach(day => {
          row[day.key] = previousRow[day.key] ?? null;
        });

        nextData[employee.id] = row;
      });

      if (daysOff.length > 0) {
        daysOff.forEach(entry => {
          const row = nextData[entry.employee_id];

          if (!row) {
            return;
          }

          const dayKey = toCalendarDayKey(entry.date);

          if (!dayKey || !(dayKey in row)) {
            return;
          }

          row[dayKey] = entry.status_id ?? null;
        });
      }

      return nextData;
    });

    setTagData(() => {
      const nextData: Record<string, Record<string, string | null>> = {};

      employees.forEach(employee => {
        const assignments = employeeTagsByType[employee.id] ?? {};
        const row: Record<string, string | null> = {};

        tagColumns.forEach(tagTypeId => {
          row[tagTypeId] = assignments[tagTypeId] ?? null;
        });

        nextData[employee.id] = row;
      });

      return nextData;
    });
  }, [calendarDays, daysOff, employeeTagsByType, employees, setScheduleData, setTagData, tagColumns]);

  useEffect(() => {
    reportFilterHydratedRef.current = false;
    reportFilterTagIdsRef.current = {};
    setReportTagFilters({});
  }, [reportFilterStorageKey]);

  useEffect(() => {
    if (tagTypes.length === 0) {
      setReportTagFilters({});
      return;
    }

    let storedSelections: Record<string, string[]> | null = null;

    if (!reportFilterHydratedRef.current && typeof window !== 'undefined') {
      try {
        const raw = window.localStorage.getItem(reportFilterStorageKey);
        storedSelections = raw ? (JSON.parse(raw) as Record<string, string[]>) : null;
      } catch (error) {
        console.error('Failed to parse report tag filters', error);
      }
    }

    setReportTagFilters(prev => {
      const next: TagFilterSelection = {};

      tagTypes.forEach(tagType => {
        const tagsForType = filterTagsByTypeId.get(tagType.id) ?? [];
        const allIds = tagsForType.map(tag => tag.id);
        const baseSelection = reportFilterHydratedRef.current ? prev[tagType.id] : undefined;
        const storedSelection = !reportFilterHydratedRef.current ? storedSelections?.[tagType.id] : undefined;
        const previousIds = reportFilterTagIdsRef.current[tagType.id] ?? allIds;
        const newIds = allIds.filter(id => !previousIds.includes(id));

        const hasExplicitEmptySelection =
          Boolean(baseSelection && baseSelection.size === 0) ||
          Boolean(storedSelection && storedSelection.length === 0);

        let selection = baseSelection ? Array.from(baseSelection) : storedSelection ?? allIds;
        selection = selection.filter(id => allIds.includes(id));

        if (selection.length === 0 && allIds.length > 0 && !hasExplicitEmptySelection) {
          selection = allIds;
        }

        if (!hasExplicitEmptySelection && newIds.length > 0) {
          selection = Array.from(new Set([...selection, ...newIds]));
        }

        next[tagType.id] = new Set(selection);
        reportFilterTagIdsRef.current[tagType.id] = allIds;
      });

      reportFilterHydratedRef.current = true;
      return next;
    });
  }, [filterTagsByTypeId, reportFilterStorageKey, tagTypes]);

  useEffect(() => {
    if (!reportFilterHydratedRef.current || typeof window === 'undefined') {
      return;
    }

    try {
      const payload = Object.fromEntries(
        Object.entries(reportTagFilters).map(([tagTypeId, selection]) => [
          tagTypeId,
          Array.from(selection ?? []),
        ])
      );

      window.localStorage.setItem(reportFilterStorageKey, JSON.stringify(payload));
    } catch (error) {
      console.error('Failed to persist report tag filters', error);
    }
  }, [reportFilterStorageKey, reportTagFilters]);

  useEffect(() => {
    if (paletteStatuses.length === 0) {
      setSelectedStatus(null);
      return;
    }

    setSelectedStatus(prev => {
      if (prev && paletteStatuses.some(status => status.id === prev)) {
        return prev;
      }

      return paletteStatuses[0].id;
    });
  }, [paletteStatuses]);

  const handleQuickReportRange = useCallback(
    (range: 'last365' | 'ytd' | 'thisYear' | 'thisMonth' | 'prevMonth') => {
      const today = new Date();
      const currentYear = today.getFullYear();
      const currentMonth = today.getMonth();

      const todayNormalized = new Date(currentYear, currentMonth, today.getDate());

      let rangeStart: Date;
      let rangeEnd: Date;

      switch (range) {
        case 'last365': {
          const start = new Date(todayNormalized);
          start.setDate(start.getDate() - 364);
          rangeStart = start;
          rangeEnd = todayNormalized;
          break;
        }
        case 'ytd':
          rangeStart = new Date(currentYear, 0, 1);
          rangeEnd = todayNormalized;
          break;
        case 'thisYear':
          rangeStart = new Date(currentYear, 0, 1);
          rangeEnd = new Date(currentYear, 11, 31);
          break;
        case 'thisMonth':
          rangeStart = new Date(currentYear, currentMonth, 1);
          rangeEnd = new Date(currentYear, currentMonth + 1, 0);
          break;
        case 'prevMonth':
          {
            const previousMonthDate = new Date(currentYear, currentMonth - 1, 1);
            const prevYear = previousMonthDate.getFullYear();
            const prevMonth = previousMonthDate.getMonth();
            rangeStart = new Date(prevYear, prevMonth, 1);
            rangeEnd = new Date(prevYear, prevMonth + 1, 0);
          }
          break;
        default:
          return;
      }

      setReportStartDate(formatDateInput(rangeStart));
      setReportEndDate(formatDateInput(rangeEnd));
    },
    [setReportStartDate, setReportEndDate]
  );

  const calendarRef = useRef<HTMLDivElement>(null);
  const calendarHeaderRef = useRef<HTMLDivElement>(null);
  const calendarBodyRef = useRef<HTMLDivElement>(null);
  const hoverIndicatorRef = useRef<HTMLDivElement>(null);
  const hoverCellElementRef = useRef<HTMLDivElement | null>(null);
  const scaledTableRef = useRef<HTMLDivElement>(null);
  const tableViewportRef = useRef<HTMLDivElement>(null);
  const lastPaintedCellRef = useRef<string | null>(null);
  const lastMarkerPaintedCellRef = useRef<string | null>(null);
  const hoverCellMetaRef = useRef<{
    employeeId: string;
    dayKey: string;
    isWeekend: boolean;
    employeeIndex: number;
    dayIndex: number;
  } | null>(null);
  const lastPaintedPositionRef = useRef<{ employeeIndex: number; dayIndex: number } | null>(null);
  
  // Attach native wheel event listeners: vertical wheel -> horizontal calendar scroll (sync header + body).
  useEffect(() => {
    if (tenantLoading) {
      return;
    }

    const calendarBodyElement = calendarRef.current;
    const calendarHeaderElement = calendarHeaderRef.current;

    if (!calendarBodyElement && !calendarHeaderElement) {
      return;
    }

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      e.stopPropagation();

      const primary = calendarBodyElement ?? calendarHeaderElement!;
      const nextScrollLeft = primary.scrollLeft + e.deltaY;

      if (calendarBodyElement) {
        calendarBodyElement.scrollLeft = nextScrollLeft;
      }
      if (calendarHeaderElement) {
        calendarHeaderElement.scrollLeft = nextScrollLeft;
      }
    };
    
    calendarBodyElement?.addEventListener('wheel', handleWheel, { passive: false });
    calendarHeaderElement?.addEventListener('wheel', handleWheel, { passive: false });
    
    return () => {
      calendarBodyElement?.removeEventListener('wheel', handleWheel);
      calendarHeaderElement?.removeEventListener('wheel', handleWheel);
    };
  }, [tenantLoading]);

  useEffect(() => {
    if (tenantLoading) {
      return;
    }

    const calendarBodyElement = calendarRef.current;
    const calendarHeaderElement = calendarHeaderRef.current;

    if (!calendarBodyElement || !calendarHeaderElement) {
      return;
    }

    let isSyncingScroll = false;

    const syncScroll = (source: HTMLDivElement, target: HTMLDivElement) => {
      if (isSyncingScroll || target.scrollLeft === source.scrollLeft) {
        return;
      }

      isSyncingScroll = true;
      target.scrollLeft = source.scrollLeft;
      requestAnimationFrame(() => {
        isSyncingScroll = false;
      });
    };

    const handleBodyScroll = () => {
      syncScroll(calendarBodyElement, calendarHeaderElement);
    };

    const handleHeaderScroll = () => {
      syncScroll(calendarHeaderElement, calendarBodyElement);
    };

    calendarBodyElement.addEventListener('scroll', handleBodyScroll, { passive: true });
    calendarHeaderElement.addEventListener('scroll', handleHeaderScroll, { passive: true });

    return () => {
      calendarBodyElement.removeEventListener('scroll', handleBodyScroll);
      calendarHeaderElement.removeEventListener('scroll', handleHeaderScroll);
    };
  }, [tenantLoading]);

  useEffect(() => {
    const handlePointerRelease = () => {
      setIsMouseDown(false);
      lastPaintedCellRef.current = null;
      lastMarkerPaintedCellRef.current = null;
      lastPaintedPositionRef.current = null;
      rollerTargetGroupRef.current = null;
      setHoveredDayIndex(null);
      setRollerHoverGroup(null);
      const indicator = hoverIndicatorRef.current;
      if (indicator) {
        indicator.style.opacity = '0';
      }
    };

    window.addEventListener('mouseup', handlePointerRelease);
    window.addEventListener('touchend', handlePointerRelease);
    window.addEventListener('touchcancel', handlePointerRelease);

    return () => {
      window.removeEventListener('mouseup', handlePointerRelease);
      window.removeEventListener('touchend', handlePointerRelease);
      window.removeEventListener('touchcancel', handlePointerRelease);
    };
  }, []);

  const scrollToToday = useCallback(() => {
    if (tenantLoading || calendarDays.length === 0) {
      return;
    }

    const calendarElement = calendarRef.current;

    if (!calendarElement) {
      return;
    }

    const today = new Date();
    const normalized = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    const targetIndex = (() => {
      const exactMatch = calendarDays.findIndex(day => {
        const dayDate = day.date;
        return (
          dayDate.getFullYear() === normalized.getFullYear() &&
          dayDate.getMonth() === normalized.getMonth() &&
          dayDate.getDate() === normalized.getDate()
        );
      });

      if (exactMatch !== -1) {
        return exactMatch;
      }

      const nextFutureIndex = calendarDays.findIndex(day => day.date > normalized);
      if (nextFutureIndex !== -1) {
        return nextFutureIndex;
      }

      return calendarDays.length - 1;
    })();

    const targetDay = calendarDays[targetIndex];

    if (!targetDay) {
      setTodayDayKey(prev => (prev === null ? prev : null));
      return;
    }

    setTodayDayKey(prev => (prev === targetDay.key ? prev : targetDay.key));

    requestAnimationFrame(() => {
      const container = calendarRef.current;

      if (!container) {
        return;
      }

      const targetCenter = targetIndex * CALENDAR_CELL_WIDTH + CALENDAR_CELL_WIDTH / 2;
      const desiredScrollLeft = targetCenter - container.clientWidth / 2;
      const maxScroll = Math.max(0, calendarPixelWidth - container.clientWidth);

      container.scrollLeft = Math.min(Math.max(0, desiredScrollLeft), maxScroll);

      const headerContainer = calendarHeaderRef.current;
      if (headerContainer && headerContainer.scrollLeft !== container.scrollLeft) {
        headerContainer.scrollLeft = container.scrollLeft;
      }
    });
  }, [calendarDays, calendarPixelWidth, tenantLoading]);

  useLayoutEffect(() => {
    if (tenantLoading) {
      return;
    }

    let animationFrame = 0;

    const scheduleScroll = () => {
      cancelAnimationFrame(animationFrame);
      animationFrame = requestAnimationFrame(() => {
        scrollToToday();
      });
    };

    scheduleScroll();

    const calendarElement = calendarRef.current;
    let resizeObserver: ResizeObserver | null = null;

    if (calendarElement && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        scheduleScroll();
      });

      resizeObserver.observe(calendarElement);
    }

    const handleWindowResize = () => {
      scheduleScroll();
    };

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', handleWindowResize);
    }

    return () => {
      cancelAnimationFrame(animationFrame);
      resizeObserver?.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', handleWindowResize);
      }
    };
  }, [scrollToToday, tableScale, tenantLoading]);

  const scaleValue = useMemo(() => {
    const parsed = Number.parseInt(tableScale, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      return parsed / 100;
    }
    return 1;
  }, [tableScale]);

  useLayoutEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    let frame = 0;

    const measure = () => {
      const viewport = tableViewportRef.current;
      if (!viewport) {
        return;
      }

      const rect = viewport.getBoundingClientRect();
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      const bottomGutterPx = 24;
      const minMaxHeightPx = 240;
      const maxHeight = Math.max(minMaxHeightPx, viewportHeight - rect.top - bottomGutterPx);
      setTableViewportMaxHeight(maxHeight);
    };

    const scheduleMeasure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    scheduleMeasure();
    window.addEventListener('resize', scheduleMeasure);
    window.visualViewport?.addEventListener('resize', scheduleMeasure);

    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', scheduleMeasure);
      window.visualViewport?.removeEventListener('resize', scheduleMeasure);
    };
  }, []);

  // Note: header is rendered outside the vertical scroll container,
  // so we no longer need to translate it based on scrollTop.

  const todayReference = useMemo(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }, []);

  const isTodayDay = useCallback(
    (day: CalendarDay) => (todayDayKey ? todayDayKey === day.key : isSameCalendarDay(day.date, todayReference)),
    [todayDayKey, todayReference],
  );

  const hideHoverIndicator = useCallback(() => {
    const indicator = hoverIndicatorRef.current;
    if (indicator) {
      indicator.style.opacity = '0';
    }
  }, []);

  const positionHoverIndicator = useCallback(
    (
      element: HTMLDivElement,
      meta: {
        employeeId: string;
        dayKey: string;
        isWeekend: boolean;
        employeeIndex: number;
        dayIndex: number;
      }
    ) => {
      hoverCellElementRef.current = element;
      hoverCellMetaRef.current = meta;

      if (meta.isWeekend || selectedTool === 'selection') {
        setHoveredDayIndex(null);
        hideHoverIndicator();
        return;
      }

      if (selectedTool === 'fill') {
        setHoveredDayIndex(meta.dayIndex);
        hideHoverIndicator();
        return;
      }

      setHoveredDayIndex(null);

      const indicator = hoverIndicatorRef.current;
      const bodyElement = calendarBodyRef.current;

      if (!indicator || !bodyElement) {
        return;
      }

      const effectiveScale = scaleValue || 1;
      const bodyRect = bodyElement.getBoundingClientRect();
      const cellRect = element.getBoundingClientRect();
      const relativeLeft = (cellRect.left - bodyRect.left) / effectiveScale;
      const relativeTop = (cellRect.top - bodyRect.top) / effectiveScale;
      const cellWidth = cellRect.width / effectiveScale;
      const cellHeight = cellRect.height / effectiveScale;

      indicator.style.left = `${relativeLeft + (cellWidth - STATUS_CIRCLE_SIZE) / 2}px`;
      indicator.style.top = `${relativeTop + (cellHeight - STATUS_CIRCLE_SIZE) / 2}px`;
      indicator.style.opacity = '1';
    },
    [hideHoverIndicator, scaleValue, selectedTool, setHoveredDayIndex]
  );

  const clearHoverIndicator = useCallback(() => {
    hoverCellElementRef.current = null;
    hoverCellMetaRef.current = null;
    setHoveredDayIndex(null);
    setRollerHoverGroup(null);
    hideHoverIndicator();
  }, [hideHoverIndicator, setHoveredDayIndex]);

  const resetStatusForm = useCallback(() => {
    setNewStatusName('');
    setNewStatusColor(statusColorOptions[0]);
    setNewStatusEmoji(emojiPalette[0].value);
    setStatusFormError(null);
    setIsColorPickerOpen(false);
    setIsEmojiPickerOpen(false);
    setColorPopoverPosition(null);
    setEmojiPopoverPosition(null);
  }, []);

  const handleApplyNewStatus = useCallback(async () => {
    if (!companyId) {
      setStatusFormError('Workspace unavailable.');
      return;
    }

    const trimmedName = newStatusName.trim();

    if (!trimmedName || !newStatusColor || !newStatusEmoji) {
      setStatusFormError('Name, color, and emoji are required.');
      return;
    }

    setIsSavingStatus(true);
    setStatusFormError(null);

    try {
      const { data, error } = await supabaseClient
        .from('statuses')
        .insert({
          company_id: companyId,
          name: trimmedName,
          color: newStatusColor,
          emoji: newStatusEmoji,
          created_at: new Date().toISOString(),
        })
        .select('id, company_id, name, color, emoji, created_at, deleted_at')
        .single();

      if (error) {
        throw error;
      }

      if (data) {
        setStatuses(prev => [...prev, data]);
        setSelectedStatus(data.id);
        setSelectedMarker(null);
        setSelectedTool('brush');
        setIsAddStatusOpen(false);
        resetStatusForm();
      }
    } catch (error) {
      console.error('Failed to create status', error);
      setStatusFormError(error instanceof Error ? error.message : 'Unable to create status.');
    } finally {
      setIsSavingStatus(false);
    }
  }, [
    companyId,
    newStatusColor,
    newStatusEmoji,
    newStatusName,
    resetStatusForm,
    setSelectedMarker,
    setSelectedStatus,
    setSelectedTool,
    setStatuses,
    supabaseClient,
  ]);

  const handleSelectTagType = useCallback((tagTypeId: string) => {
    setSelectedTagTypeId(tagTypeId);
    setTagTypeFormError(null);
  }, []);

  const handleAddTagType = useCallback(async () => {
    if (!companyId) {
      setTagTypeFormError('Workspace unavailable.');
      return;
    }

    const trimmedName = newTagTypeName.trim();

    if (!trimmedName) {
      setTagTypeFormError('Tag class name is required.');
      return;
    }

    setIsSavingTagType(true);
    setTagTypeFormError(null);

    try {
      const { data, error } = await supabaseClient
        .from('tag_types')
        .insert({
          company_id: companyId,
          name: trimmedName,
          created_at: new Date().toISOString(),
        })
        .select('id, company_id, name, created_at')
        .single();

      if (error) {
        throw error;
      }

      if (data) {
        setTagTypes(prev => [...prev, data]);
        setSelectedTagTypeId(data.id);
        setEditTagTypeName(data.name);
        setIsAddingTagType(false);
        setNewTagTypeName('');
      }
    } catch (error) {
      setTagTypeFormError(error instanceof Error ? error.message : 'Unable to create tag class.');
    } finally {
      setIsSavingTagType(false);
    }
  }, [companyId, newTagTypeName, setTagTypes, supabaseClient]);

  const handleDeleteTagType = useCallback(async () => {
    if (!companyId || !selectedTagType) {
      setTagTypeFormError('Workspace unavailable.');
      return;
    }

    setIsSavingTagType(true);
    setTagTypeFormError(null);

    try {
      const { error } = await supabaseClient
        .from('tag_types')
        .delete()
        .eq('company_id', companyId)
        .eq('id', selectedTagType.id);

      if (error) {
        throw error;
      }

      setTagTypes(prev => {
        const next = prev.filter(tagType => tagType.id !== selectedTagType.id);
        const nextSelection = next[0]?.id ?? null;
        setSelectedTagTypeId(nextSelection);
        return next;
      });

      setTags(prev => prev.filter(tag => tag.tag_type_id !== selectedTagType.id));
      setEmployeeTags(prev => prev.filter(entry => entry.tag_type_id !== selectedTagType.id));
      setIsRenamingTagType(false);
    } catch (error) {
      setTagTypeFormError(error instanceof Error ? error.message : 'Unable to delete tag class.');
    } finally {
      setIsSavingTagType(false);
    }
  }, [companyId, selectedTagType, setEmployeeTags, setTagTypes, setTags, supabaseClient]);

  const handleApplyRenameTagType = useCallback(async () => {
    if (!companyId || !selectedTagType) {
      setTagTypeFormError('Workspace unavailable.');
      return;
    }

    const trimmedName = editTagTypeName.trim();

    if (!trimmedName) {
      setTagTypeFormError('Tag class name is required.');
      return;
    }

    if (trimmedName === selectedTagType.name) {
      setIsRenamingTagType(false);
      return;
    }

    setIsSavingTagType(true);
    setTagTypeFormError(null);

    try {
      const { error } = await supabaseClient
        .from('tag_types')
        .update({ name: trimmedName })
        .eq('company_id', companyId)
        .eq('id', selectedTagType.id);

      if (error) {
        throw error;
      }

      setTagTypes(prev =>
        prev.map(tagType => (tagType.id === selectedTagType.id ? { ...tagType, name: trimmedName } : tagType))
      );
      setIsRenamingTagType(false);
    } catch (error) {
      setTagTypeFormError(error instanceof Error ? error.message : 'Unable to rename tag class.');
    } finally {
      setIsSavingTagType(false);
    }
  }, [companyId, editTagTypeName, selectedTagType, setTagTypes, supabaseClient]);

  const handleCancelRenameTagType = useCallback(() => {
    setIsRenamingTagType(false);
    setEditTagTypeName(selectedTagType?.name ?? '');
    setTagTypeFormError(null);
  }, [selectedTagType]);

  const handleTagTypeKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        void handleAddTagType();
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        setIsAddingTagType(false);
        setNewTagTypeName('');
        setTagTypeFormError(null);
      }
    },
    [handleAddTagType]
  );

  const handleTagKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>, action: () => void) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        action();
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        setTagFormError(null);
      }
    },
    []
  );

  const handleCancelTagEdit = useCallback(
    (tagId: string) => {
      const original = tags.find(tag => tag.id === tagId);

      if (!original) {
        return;
      }

      setTagDrafts(prev => ({
        ...prev,
        [tagId]: {
          name: original.name,
          color: original.color,
        },
      }));
      setTagFormError(null);
      closeTagColorPicker();
    },
    [closeTagColorPicker, tags]
  );

  const handleApplyTagEdit = useCallback(
    async (tagId: string) => {
      if (!companyId || !selectedTagType) {
        setTagFormError('Workspace unavailable.');
        return;
      }

      const draft = tagDrafts[tagId];

      if (!draft) {
        return;
      }

      const trimmedName = draft.name.trim();

      if (!trimmedName) {
        setTagFormError('Tag name is required.');
        return;
      }

      setTagSavingId(tagId);
      setTagFormError(null);

      try {
        const { error } = await supabaseClient
          .from('tags')
          .update({ name: trimmedName, color: draft.color })
          .eq('company_id', companyId)
          .eq('id', tagId)
          .eq('tag_type_id', selectedTagType.id);

        if (error) {
          throw error;
        }

        setTags(prev =>
          prev.map(tag => (tag.id === tagId ? { ...tag, name: trimmedName, color: draft.color } : tag))
        );
        setTagDrafts(prev => {
          const next = { ...prev };
          delete next[tagId];
          return next;
        });
      } catch (error) {
        setTagFormError(error instanceof Error ? error.message : 'Unable to update tag.');
      } finally {
        setTagSavingId(null);
      }
    },
    [companyId, selectedTagType, setTags, supabaseClient, tagDrafts]
  );

  const handleDeleteTag = useCallback(
    async (tagId: string) => {
      if (!companyId || !selectedTagType) {
        setTagFormError('Workspace unavailable.');
        return;
      }

      setTagDeletingId(tagId);
      setTagFormError(null);

      try {
        const { error } = await supabaseClient
          .from('tags')
          .delete()
          .eq('company_id', companyId)
          .eq('id', tagId)
          .eq('tag_type_id', selectedTagType.id);

        if (error) {
          throw error;
        }

        setTags(prev => prev.filter(tag => tag.id !== tagId));
        setEmployeeTags(prev => prev.filter(entry => entry.tag_id !== tagId));
        setTagDrafts(prev => {
          const next = { ...prev };
          delete next[tagId];
          return next;
        });
      } catch (error) {
        setTagFormError(error instanceof Error ? error.message : 'Unable to delete tag.');
      } finally {
        setTagDeletingId(null);
        closeTagColorPicker();
      }
    },
    [closeTagColorPicker, companyId, selectedTagType, setEmployeeTags, setTags, supabaseClient]
  );

  const handleCreateTagRow = useCallback(async () => {
    if (!companyId || !selectedTagType) {
      setTagFormError('Workspace unavailable.');
      return;
    }

    const trimmedName = newTagRowName.trim();

    if (!trimmedName) {
      setTagFormError('Tag name is required.');
      return;
    }

    setTagSavingId('new');
    setTagFormError(null);

    try {
      const { data, error } = await supabaseClient
        .from('tags')
        .insert({
          company_id: companyId,
          tag_type_id: selectedTagType.id,
          name: trimmedName,
          color: newTagRowColor,
          created_at: new Date().toISOString(),
        })
        .select('id, company_id, tag_type_id, name, color, created_at')
        .single();

      if (error) {
        throw error;
      }

      if (data) {
        setTags(prev => [...prev, data]);
        setTagDrafts(prev => ({
          ...prev,
          [data.id]: {
            name: data.name,
            color: data.color,
          },
        }));
        setNewTagRowName('');
        setNewTagRowColor(statusColorOptions[0]);
      }
    } catch (error) {
      setTagFormError(error instanceof Error ? error.message : 'Unable to create tag.');
    } finally {
      setTagSavingId(null);
    }
  }, [companyId, newTagRowColor, newTagRowName, selectedTagType, setTags, statusColorOptions, supabaseClient]);

  const upsertEmployeeTag = useCallback(
    async (tagId: string, options?: { closeOnSuccess?: boolean }) => {
      if (!companyId || !tagPopoverTarget) {
        setTagPopoverError('Workspace unavailable.');
        return;
      }

      const { employeeId, tagTypeId } = tagPopoverTarget;
      const previousTagId = tagDataRef.current[employeeId]?.[tagTypeId] ?? null;

      setTagPopoverLoading(true);
      setTagPopoverError(null);

      setTagData(prev => {
        const next = { ...prev };
        next[employeeId] = { ...(next[employeeId] ?? {}) };
        next[employeeId][tagTypeId] = tagId;
        return next;
      });

      try {
        const { data, error } = await supabaseClient
          .from('employee_tags')
          .upsert(
            {
              company_id: companyId,
              employee_id: employeeId,
              tag_id: tagId,
              tag_type_id: tagTypeId,
              created_at: new Date().toISOString(),
            },
            { onConflict: 'employee_id,tag_type_id' }
          )
          .select('id, company_id, employee_id, tag_id, tag_type_id, created_at')
          .single();

        if (error) {
          throw error;
        }

        if (data) {
          setEmployeeTags(prev => {
            const existingIndex = prev.findIndex(
              entry => entry.employee_id === data.employee_id && entry.tag_type_id === data.tag_type_id
            );

            if (existingIndex >= 0) {
              const next = [...prev];
              next[existingIndex] = data;
              return next;
            }

            return [...prev, data];
          });
        }

        if (options?.closeOnSuccess) {
          closeTagPopover();
        }
      } catch (error) {
        setTagData(prev => {
          const next = { ...prev };
          next[employeeId] = { ...(next[employeeId] ?? {}) };
          next[employeeId][tagTypeId] = previousTagId;
          return next;
        });
        setTagPopoverError(error instanceof Error ? error.message : 'Unable to update tag.');
      } finally {
        setTagPopoverLoading(false);
      }
    },
    [closeTagPopover, companyId, setEmployeeTags, setTagData, supabaseClient, tagPopoverTarget]
  );

  const handleCreateTag = useCallback(async () => {
    if (!companyId || !tagPopoverTarget) {
      setTagPopoverError('Workspace unavailable.');
      return;
    }

    const trimmedName = newTagName.trim();

    if (!trimmedName) {
      setTagPopoverError('Tag name is required.');
      return;
    }

    setTagPopoverLoading(true);
    setTagPopoverError(null);

    try {
      const { data, error } = await supabaseClient
        .from('tags')
        .insert({
          company_id: companyId,
          tag_type_id: tagPopoverTarget.tagTypeId,
          name: trimmedName,
          color: newTagColor,
          created_at: new Date().toISOString(),
        })
        .select('id, company_id, tag_type_id, name, color, created_at')
        .single();

      if (error) {
        throw error;
      }

      if (data) {
        setTags(prev => [...prev, data]);
        setNewTagName('');
        await upsertEmployeeTag(data.id, { closeOnSuccess: true });
      }
    } catch (error) {
      setTagPopoverError(error instanceof Error ? error.message : 'Unable to create tag.');
    } finally {
      setTagPopoverLoading(false);
    }
  }, [companyId, newTagColor, newTagName, setTags, supabaseClient, tagPopoverTarget, upsertEmployeeTag]);

  const handleSelectTag = useCallback(
    (tagId: string) => {
      void upsertEmployeeTag(tagId, { closeOnSuccess: true });
    },
    [upsertEmployeeTag]
  );

  const handleClearTag = useCallback(async () => {
    if (!companyId || !tagPopoverTarget) {
      setTagPopoverError('Workspace unavailable.');
      return;
    }

    const { employeeId, tagTypeId } = tagPopoverTarget;
    const previousTagId = tagDataRef.current[employeeId]?.[tagTypeId] ?? null;

    setTagPopoverLoading(true);
    setTagPopoverError(null);

    setTagData(prev => {
      const next = { ...prev };
      next[employeeId] = { ...(next[employeeId] ?? {}) };
      next[employeeId][tagTypeId] = null;
      return next;
    });

    try {
      const { error } = await supabaseClient
        .from('employee_tags')
        .delete()
        .eq('company_id', companyId)
        .eq('employee_id', employeeId)
        .eq('tag_type_id', tagTypeId);

      if (error) {
        throw error;
      }

      setEmployeeTags(prev =>
        prev.filter(entry => !(entry.employee_id === employeeId && entry.tag_type_id === tagTypeId))
      );
      closeTagPopover();
    } catch (error) {
      setTagData(prev => {
        const next = { ...prev };
        next[employeeId] = { ...(next[employeeId] ?? {}) };
        next[employeeId][tagTypeId] = previousTagId;
        return next;
      });
      setTagPopoverError(error instanceof Error ? error.message : 'Unable to clear tag.');
    } finally {
      setTagPopoverLoading(false);
    }
  }, [closeTagPopover, companyId, setEmployeeTags, setTagData, supabaseClient, tagPopoverTarget]);

  const handleNewTagKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        void handleCreateTag();
        return;
      }

      if (event.key === 'Escape') {
        event.preventDefault();
        closeTagPopover();
      }
    },
    [closeTagPopover, handleCreateTag]
  );

  const clearStatusFromSchedule = useCallback(
    (statusId: string) => {
      setScheduleData(prev => {
        let changedAny = false;
        const next: ScheduleMatrix = {};

        Object.entries(prev).forEach(([employeeId, days]) => {
          let changed = false;
          const updated: Record<string, string | null> = { ...days };

          Object.entries(updated).forEach(([dayKey, value]) => {
            if (value === statusId) {
              updated[dayKey] = null;
              changed = true;
              changedAny = true;
            }
          });

          next[employeeId] = changed ? updated : days;
        });

        return changedAny ? next : prev;
      });
    },
    [setScheduleData]
  );

  const handleOpenAddStatus = useCallback(() => {
    resetStatusForm();
    const anchor = addStatusButtonRef.current?.getBoundingClientRect();
    if (anchor) {
      const modalWidth = 320;
      const spacing = 8;
      const left = Math.min(
        Math.max(12, anchor.left),
        Math.max(12, (typeof window !== 'undefined' ? window.innerWidth : modalWidth) - modalWidth - 12)
      );
      const top = (anchor.bottom ?? 0) + spacing;
      setAddStatusPosition({ top, left, width: modalWidth });
    } else {
      setAddStatusPosition(null);
    }
    setColorPopoverPosition(null);
    setEmojiPopoverPosition(null);
    setIsAddStatusOpen(true);
    setSelectedMarker(null);
    setSelectedStatus(null);
    setSelectedTool('brush');
  }, [resetStatusForm, setSelectedMarker, setSelectedStatus, setSelectedTool]);

  const handleCloseAddStatus = useCallback(() => {
    setIsAddStatusOpen(false);
    setStatusFormError(null);
    setIsColorPickerOpen(false);
    setIsEmojiPickerOpen(false);
    setColorPopoverPosition(null);
    setEmojiPopoverPosition(null);
    setAddStatusPosition(null);
  }, []);

  const handleApplyEditStatus = useCallback(async () => {
    if (!companyId || !selectedEditStatus) {
      setEditStatusFormError('Workspace unavailable or status not selected.');
      return;
    }

    const trimmedName = editStatusName.trim();

    if (!trimmedName) {
      setEditStatusFormError('Name is required.');
      return;
    }

    setIsSavingEditStatus(true);
    setEditStatusFormError(null);

    try {
      const { data, error } = await supabaseClient
        .from('statuses')
        .update({
          name: trimmedName,
          color: editStatusColor,
          emoji: editStatusEmoji,
          deleted_at: editStatusDeletedAt,
        })
        .eq('company_id', companyId)
        .eq('id', selectedEditStatus.id)
        .select('id, company_id, name, color, emoji, created_at, deleted_at')
        .single();

      if (error) {
        throw error;
      }

      if (data) {
        setStatuses(prev => prev.map(item => (item.id === data.id ? { ...item, ...data } : item)));
        loadStatusIntoEditForm(data as (typeof statuses)[number]);

        if (data.deleted_at && selectedStatus === data.id) {
          setSelectedStatus(null);
        }
      }
    } catch (error) {
      console.error('Failed to update status', error);
      setEditStatusFormError(error instanceof Error ? error.message : 'Unable to update status.');
    } finally {
      setIsSavingEditStatus(false);
    }
  }, [
    companyId,
    editStatusColor,
    editStatusDeletedAt,
    editStatusEmoji,
    editStatusName,
    loadStatusIntoEditForm,
    selectedEditStatus,
    selectedStatus,
    setStatuses,
    supabaseClient,
  ]);

  const handleHideOrUnhideStatus = useCallback(() => {
    setEditStatusDeletedAt(prev => (prev ? null : new Date().toISOString()));
  }, []);

  const handleDeleteEditStatus = useCallback(async () => {
    if (!companyId || !selectedEditStatus) {
      setEditStatusFormError('Workspace unavailable or status not selected.');
      return;
    }

    setIsSavingEditStatus(true);
    setEditStatusFormError(null);

    try {
      await supabaseClient
        .from('days_off')
        .update({ status_id: null })
        .eq('company_id', companyId)
        .eq('status_id', selectedEditStatus.id);

      const { error } = await supabaseClient
        .from('statuses')
        .delete()
        .eq('company_id', companyId)
        .eq('id', selectedEditStatus.id);

      if (error) {
        throw error;
      }

      const remaining = statuses.filter(item => item.id !== selectedEditStatus.id);
      setStatuses(remaining);
      clearStatusFromSchedule(selectedEditStatus.id);

      if (selectedStatus === selectedEditStatus.id) {
        setSelectedStatus(null);
      }

      const nextStatus = remaining[0] ?? null;
      setSelectedEditStatusId(nextStatus?.id ?? null);
      loadStatusIntoEditForm(nextStatus);
    } catch (error) {
      console.error('Failed to delete status', error);
      setEditStatusFormError(error instanceof Error ? error.message : 'Unable to delete status.');
    } finally {
      setIsSavingEditStatus(false);
    }
  }, [
    clearStatusFromSchedule,
    companyId,
    loadStatusIntoEditForm,
    selectedEditStatus,
    selectedStatus,
    setStatuses,
    statuses,
    supabaseClient,
  ]);

  const handleDismissEditStatuses = useCallback(() => {
    handleCancelEditStatus();
    handleCloseEditStatuses();
  }, [handleCancelEditStatus, handleCloseEditStatuses]);

  useLayoutEffect(() => {
    if (!isAddStatusOpen || typeof window === 'undefined') {
      return;
    }

    const updatePosition = () => {
      const anchor = addStatusButtonRef.current?.getBoundingClientRect();
      if (!anchor) {
        return;
      }

      const modalWidth = 320;
      const spacing = 8;
      const left = Math.min(
        Math.max(12, anchor.left),
        Math.max(12, window.innerWidth - modalWidth - 12)
      );
      const top = anchor.bottom + spacing;
      setAddStatusPosition({ top, left, width: modalWidth });
    };

    updatePosition();

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isAddStatusOpen]);

  useLayoutEffect(() => {
    if (!isTagPopoverOpen || typeof window === 'undefined') {
      return;
    }

    const updatePosition = () => {
      const anchor = tagPopoverAnchorRef.current?.getBoundingClientRect();
      if (!anchor) {
        closeTagPopover();
        return;
      }

      const width = tagPopoverPosition?.width ?? 260;
      const spacing = 8;
      const left = clampPosition(
        anchor.left + anchor.width / 2 - width / 2,
        12,
        Math.max(12, window.innerWidth - width - 12)
      );
      const top = anchor.bottom + spacing;
      setTagPopoverPosition({ top, left, width });
    };

    updatePosition();

    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);

    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [clampPosition, closeTagPopover, isTagPopoverOpen, tagPopoverPosition?.width]);

  useEffect(() => {
    if (!isTagPopoverOpen) {
      return;
    }

    const handleClickAway = (event: MouseEvent) => {
      const target = event.target as Node | null;

      if (
        (tagPopoverRef.current && target && tagPopoverRef.current.contains(target)) ||
        (tagPopoverAnchorRef.current && target && tagPopoverAnchorRef.current.contains(target)) ||
        (newTagColorPopoverRef.current && target && newTagColorPopoverRef.current.contains(target))
      ) {
        return;
      }

      closeTagPopover();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeTagPopover();
      }
    };

    document.addEventListener('mousedown', handleClickAway);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickAway);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [closeTagPopover, isTagPopoverOpen]);

  useEffect(() => {
    if (!tagPopoverTarget) {
      return;
    }

    const employeeExists = employees.some(employee => employee.id === tagPopoverTarget.employeeId);
    const tagTypeExists = tagColumns.includes(tagPopoverTarget.tagTypeId);

    if (!employeeExists || !tagTypeExists) {
      closeTagPopover();
    }
  }, [closeTagPopover, employees, tagColumns, tagPopoverTarget]);

  const selectStatus = (statusId: string) => {
    setSelectedMarker(null);
    setIsAddStatusOpen(false);
    setSelectedStatus(statusId);
  };

  const selectMarker = (marker: MarkerType) => {
    setSelectedMarker(prev => (prev === marker ? null : marker));
    setSelectedTool('brush');
    setIsAddStatusOpen(false);
    setSelectedStatus(null);
  };

  const selectTool = (toolId: string) => {
    setSelectedTool(toolId);

    if (toolId !== 'brush') {
      setSelectedMarker(null);
    }
  };

  const selectSortColumn = (column: string) => {
    setSelectedSortColumn(selectedSortColumn === column ? null : column);
  };

  useEffect(() => {
    if (selectedTool !== 'fill' && selectedTool !== 'roller') {
      setHoveredDayIndex(null);
    }

    if (selectedTool !== 'roller') {
      setRollerHoverGroup(null);
    }
  }, [selectedTool, setHoveredDayIndex]);

  useEffect(() => {
    if (selectedTool === 'roller' && !selectedSortColumn) {
      setSelectedTool('brush');
      setRollerHoverGroup(null);
    }
  }, [selectedSortColumn, selectedTool]);

  useEffect(() => {
    if (selectedTool !== 'roller') {
      rollerTargetGroupRef.current = null;
    }
  }, [selectedTool]);

  useEffect(() => {
    if (selectedStatus && statuses.some(status => status.id === selectedStatus && status.deleted_at)) {
      setSelectedStatus(null);
    }
  }, [selectedStatus, statuses]);

  useEffect(() => {
    if (selectedTool === 'fill' || selectedTool === 'roller') {
      hideHoverIndicator();
      if (hoverCellMetaRef.current) {
        setHoveredDayIndex(hoverCellMetaRef.current.dayIndex);
      }
      if (selectedTool !== 'roller') {
        setRollerHoverGroup(null);
      }
      return;
    }

    if (hoverCellElementRef.current && hoverCellMetaRef.current) {
      positionHoverIndicator(hoverCellElementRef.current, hoverCellMetaRef.current);
    }
  }, [hideHoverIndicator, positionHoverIndicator, selectedTool, setHoveredDayIndex]);

  useEffect(() => {
    if (selectedMarker) {
      clearHoverIndicator();
      setHoveredDayIndex(null);
    }
  }, [clearHoverIndicator, selectedMarker, setHoveredDayIndex]);

  const applyMarkerToCell = useCallback(
    async (employeeId: string, dayKey: string) => {
      if (!companyId || !selectedMarker) {
        return;
      }

      const cellIdentifier = `${employeeId}-${dayKey}-${selectedMarker}`;

      if (lastMarkerPaintedCellRef.current === cellIdentifier) {
        return;
      }

      const isoDate = formatDayKeyToIsoDate(dayKey);

      if (!isoDate) {
        return;
      }

      const employee = employeeLookup.get(employeeId);
      const existingValue =
        selectedMarker === 'birthday' ? employee?.birthday ?? null : employee?.first_day ?? null;

      if (existingValue === isoDate) {
        lastMarkerPaintedCellRef.current = cellIdentifier;
        return;
      }

      try {
        await supabaseClient
          .from('employees')
          .update(selectedMarker === 'birthday' ? { birthday: isoDate } : { first_day: isoDate })
          .eq('company_id', companyId)
          .eq('id', employeeId);

        setEmployees(prev =>
          prev.map(item =>
            item.id === employeeId
              ? {
                  ...item,
                  ...(selectedMarker === 'birthday'
                    ? { birthday: isoDate }
                    : { first_day: isoDate }),
                }
              : item
          )
        );

        lastMarkerPaintedCellRef.current = cellIdentifier;
      } catch (error) {
        console.error('Failed to persist employee marker', error);
      }
    },
    [companyId, employeeLookup, formatDayKeyToIsoDate, selectedMarker, setEmployees, supabaseClient]
  );
  const applyStatusToGroup = useCallback(
    (employeeIds: string[], dayKey: string) => {
      if (!selectedStatus) {
        return;
      }

      const dayEntry = calendarDayLookup.get(dayKey);

      if (!dayEntry || dayEntry.day.isWeekend) {
        return;
      }

      const currentSchedule = scheduleDataRef.current;
      const updates: Array<{ employeeId: string; statusId: string }> = [];

      employeeIds.forEach(employeeId => {
        const existingSchedule = currentSchedule[employeeId] ?? {};
        const currentValue = existingSchedule[dayKey] ?? null;

        if (currentValue === selectedStatus) {
          return;
        }

        updates.push({ employeeId, statusId: selectedStatus });
      });

      if (updates.length === 0) {
        return;
      }

      const nextSchedule: ScheduleMatrix = { ...currentSchedule };

      updates.forEach(update => {
        const existingSchedule = nextSchedule[update.employeeId] ?? {};

        nextSchedule[update.employeeId] = {
          ...existingSchedule,
          [dayKey]: update.statusId,
        };
      });

      setScheduleData(nextSchedule);

      updates.forEach(update => {
        void persistDayOff({
          ...update,
          dayKey,
        });
      });
    },
    [calendarDayLookup, persistDayOff, selectedStatus, setScheduleData]
  );
  const applyStatusToCell = useCallback(
    (employeeId: string, dayKey: string) => {
      const dayEntry = calendarDayLookup.get(dayKey);

      if (!dayEntry || dayEntry.day.isWeekend) {
        return;
      }

      if ((selectedTool === 'brush' || selectedTool === 'fill') && !selectedStatus) {
        return;
      }

      const cellIdentifier =
        selectedTool === 'fill' ? `column-${dayKey}` : `${employeeId}-${dayKey}`;

      if (lastPaintedCellRef.current === cellIdentifier) {
        return;
      }

      lastPaintedCellRef.current = cellIdentifier;

      if (selectedTool === 'selection') {
        return;
      }

      const currentSchedule = scheduleDataRef.current;

      if (selectedTool === 'fill' && selectedStatus) {
        const updates: Array<{ employeeId: string; statusId: string }> = [];

        employees.forEach(employee => {
          const existingSchedule = currentSchedule[employee.id] ?? {};
          const currentValue = existingSchedule[dayKey] ?? null;

          if (currentValue === selectedStatus) {
            return;
          }

          updates.push({ employeeId: employee.id, statusId: selectedStatus });
        });

        if (updates.length === 0) {
          return;
        }

        const nextSchedule: ScheduleMatrix = { ...currentSchedule };

        updates.forEach(update => {
          const existingSchedule = nextSchedule[update.employeeId] ?? {};

          nextSchedule[update.employeeId] = {
            ...existingSchedule,
            [dayKey]: update.statusId,
          };
        });

        setScheduleData(nextSchedule);

        updates.forEach(update => {
          void persistDayOff({
            ...update,
            dayKey,
          });
        });

        return;
      }

      if (selectedTool === 'eraser') {
        const employeeSchedule = currentSchedule[employeeId] ?? {};
        const currentValue = employeeSchedule[dayKey] ?? null;

        if (currentValue === null) {
          return;
        }

        const nextSchedule: ScheduleMatrix = {
          ...currentSchedule,
          [employeeId]: {
            ...employeeSchedule,
            [dayKey]: null,
          },
        };

        setScheduleData(nextSchedule);

        void persistDayOff({
          employeeId,
          statusId: null,
          dayKey,
        });

        return;
      }

      if (selectedTool === 'brush' && selectedStatus) {
        const employeeSchedule = currentSchedule[employeeId] ?? {};
        const currentValue = employeeSchedule[dayKey] ?? null;

        if (currentValue === selectedStatus) {
          return;
        }

        const nextSchedule: ScheduleMatrix = {
          ...currentSchedule,
          [employeeId]: {
            ...employeeSchedule,
            [dayKey]: selectedStatus,
          },
        };

        setScheduleData(nextSchedule);

        void persistDayOff({
          employeeId,
          statusId: selectedStatus,
          dayKey,
        });
      }
    },
    [calendarDayLookup, employees, persistDayOff, selectedStatus, selectedTool, setScheduleData]
  );

  const handleCellMouseDown = (
    event: ReactMouseEvent<HTMLDivElement>,
    meta: { employeeId: string; dayKey: string; isWeekend: boolean; employeeIndex: number; dayIndex: number }
  ) => {
    event.preventDefault();

    setSelectedEmployee(meta.employeeId);

    lastMarkerPaintedCellRef.current = null;

    if (selectedMarker) {
      setIsMouseDown(true);
      lastPaintedPositionRef.current = {
        employeeIndex: meta.employeeIndex,
        dayIndex: meta.dayIndex,
      };
      void applyMarkerToCell(meta.employeeId, meta.dayKey);
      return;
    }

    if (meta.isWeekend) {
      setIsMouseDown(false);
      return;
    }

    lastPaintedCellRef.current = null;
    lastPaintedPositionRef.current = null;
    setIsMouseDown(true);

    if (selectedTool === 'selection') {
      return;
    }

    if (selectedTool === 'roller') {
      const targetGroup = getRollerGroupForEmployee(meta.employeeId);

      if (!targetGroup || targetGroup.employeeIds.length === 0) {
        setIsMouseDown(false);
        setHoveredDayIndex(null);
        setRollerHoverGroup(null);
        rollerTargetGroupRef.current = null;
        return;
      }

      setHoveredDayIndex(meta.dayIndex);
      setRollerHoverGroup(targetGroup.employeeIds);
      rollerTargetGroupRef.current = targetGroup.employeeIds;
      applyStatusToGroup(targetGroup.employeeIds, meta.dayKey);
      lastPaintedPositionRef.current = {
        employeeIndex: meta.employeeIndex,
        dayIndex: meta.dayIndex
      };
      return;
    }

    applyStatusToCell(meta.employeeId, meta.dayKey);
    lastPaintedPositionRef.current = {
      employeeIndex: meta.employeeIndex,
      dayIndex: meta.dayIndex
    };
  };

  const handleCellMouseEnter = (
    event: ReactMouseEvent<HTMLDivElement>,
    meta: { employeeId: string; dayKey: string; isWeekend: boolean; employeeIndex: number; dayIndex: number }
  ) => {
    if (selectedMarker) {
      hideHoverIndicator();
      hoverCellElementRef.current = null;
      hoverCellMetaRef.current = null;
      setHoveredDayIndex(null);

      if (isMouseDown) {
        void applyMarkerToCell(meta.employeeId, meta.dayKey);
        lastPaintedPositionRef.current = {
          employeeIndex: meta.employeeIndex,
          dayIndex: meta.dayIndex,
        };
      }

      return;
    }

    if (selectedTool === 'roller') {
      const activeGroup = rollerTargetGroupRef.current;

      if (isMouseDown && activeGroup && activeGroup.length > 0) {
        setHoveredDayIndex(meta.dayIndex);
        setRollerHoverGroup(activeGroup);
        applyStatusToGroup(activeGroup, meta.dayKey);
        lastPaintedPositionRef.current = {
          employeeIndex: meta.employeeIndex,
          dayIndex: meta.dayIndex,
        };
        return;
      }

      const targetGroup = getRollerGroupForEmployee(meta.employeeId);

      if (!targetGroup) {
        setHoveredDayIndex(null);
        setRollerHoverGroup(null);
        hideHoverIndicator();
        return;
      }

      setHoveredDayIndex(meta.dayIndex);
      setRollerHoverGroup(targetGroup.employeeIds);
      hideHoverIndicator();

      if (meta.isWeekend || !isMouseDown) {
        return;
      }

      applyStatusToGroup(targetGroup.employeeIds, meta.dayKey);
      lastPaintedPositionRef.current = {
        employeeIndex: meta.employeeIndex,
        dayIndex: meta.dayIndex,
      };
      return;
    }

    positionHoverIndicator(event.currentTarget, meta);

    if (meta.isWeekend) {
      return;
    }

    if (isMouseDown && selectedTool !== 'selection') {
      applyStatusToCell(meta.employeeId, meta.dayKey);
      lastPaintedPositionRef.current = {
        employeeIndex: meta.employeeIndex,
        dayIndex: meta.dayIndex
      };
    }
  };

  const handleCellMouseLeave = () => {
    clearHoverIndicator();
  };

  const handleCellMouseUp = () => {
    setIsMouseDown(false);
    lastPaintedCellRef.current = null;
    lastMarkerPaintedCellRef.current = null;
    lastPaintedPositionRef.current = null;
    rollerTargetGroupRef.current = null;
    setHoveredDayIndex(null);
    setRollerHoverGroup(null);
    hideHoverIndicator();
  };

  useEffect(() => {
    if (!hoverCellElementRef.current || !hoverCellMetaRef.current) {
      return;
    }

    positionHoverIndicator(hoverCellElementRef.current, hoverCellMetaRef.current);
  }, [positionHoverIndicator, scaleValue]);

  useLayoutEffect(() => {
    let frame = 0;

    const measure = () => {
      const scaledElement = scaledTableRef.current;
      if (!scaledElement) {
        return;
      }

      const rawHeight = scaledElement.scrollHeight;
      const effectiveScale = scaleValue || 1;
      const scaledHeight = rawHeight * effectiveScale;
      setTableScaledHeight(scaledHeight);
    };

    const scheduleMeasure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        requestAnimationFrame(measure);
      });
    };

    measure();
    scheduleMeasure();

    const scaledElement = scaledTableRef.current;
    scaledElement?.addEventListener('transitionend', scheduleMeasure);

    let resizeObserver: ResizeObserver | null = null;
    if (scaledElement && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        scheduleMeasure();
      });
      resizeObserver.observe(scaledElement);
    }

    if (typeof window !== 'undefined') {
      window.addEventListener('resize', scheduleMeasure);
    }

    return () => {
      cancelAnimationFrame(frame);
      scaledElement?.removeEventListener('transitionend', scheduleMeasure);
      resizeObserver?.disconnect();
      if (typeof window !== 'undefined') {
        window.removeEventListener('resize', scheduleMeasure);
      }
    };
  }, [filteredEmployees.length, scaleValue, tagColumns.length]);

  useEffect(() => {
    if (!isMouseDown) {
      return;
    }

    const handleMouseMove = (event: MouseEvent) => {
      if (!isMouseDown) {
        return;
      }

      const target = document.elementFromPoint(event.clientX, event.clientY);
      if (!(target instanceof Element)) {
        return;
      }

      const cellElement = target.closest('[data-calendar-cell="true"]') as HTMLDivElement | null;

      if (!cellElement) {
        return;
      }

      const employeeId = cellElement.dataset.employeeId;
      const dayKey = cellElement.dataset.dayKey;
      const isWeekendCell = cellElement.dataset.isWeekend === 'true';
      const employeeIndexValue = cellElement.dataset.employeeIndex;
      const dayIndexValue = cellElement.dataset.dayIndex;

      if (!employeeId || !dayKey || employeeIndexValue === undefined || dayIndexValue === undefined) {
        return;
      }

      const employeeIndex = Number(employeeIndexValue);
      const dayIndex = Number(dayIndexValue);

      if (Number.isNaN(employeeIndex) || Number.isNaN(dayIndex)) {
        return;
      }

      const previousPosition = lastPaintedPositionRef.current;

      if (selectedMarker) {
        if (previousPosition) {
          const deltaEmployee = employeeIndex - previousPosition.employeeIndex;
          const deltaDay = dayIndex - previousPosition.dayIndex;
          const steps = Math.max(Math.abs(deltaEmployee), Math.abs(deltaDay));

          for (let step = 1; step < steps; step++) {
            const interpolatedEmployeeIndex = Math.round(
              previousPosition.employeeIndex + (deltaEmployee * step) / steps
            );
            const interpolatedDayIndex = Math.round(
              previousPosition.dayIndex + (deltaDay * step) / steps
            );

            const intermediateEmployee = filteredEmployees[interpolatedEmployeeIndex];
            const intermediateDay = calendarDays[interpolatedDayIndex];

            if (!intermediateEmployee || !intermediateDay) {
              continue;
            }

            void applyMarkerToCell(intermediateEmployee.id, intermediateDay.key);
          }
        }

        void applyMarkerToCell(employeeId, dayKey);

        lastPaintedPositionRef.current = {
          employeeIndex,
          dayIndex,
        };

        return;
      }

      if (selectedTool === 'selection') {
        return;
      }

      if (selectedTool === 'roller') {
        const targetGroup = rollerTargetGroupRef.current;

        if (!targetGroup || targetGroup.length === 0 || !selectedStatus) {
          return;
        }

        const startIndex = previousPosition?.dayIndex ?? dayIndex;
        const endIndex = dayIndex;
        const stepDirection = Math.sign(endIndex - startIndex) || 1;

        for (
          let index = startIndex;
          stepDirection > 0 ? index <= endIndex : index >= endIndex;
          index += stepDirection
        ) {
          const calendarDay = calendarDays[index];

          if (!calendarDay || calendarDay.isWeekend) {
            continue;
          }

          applyStatusToGroup(targetGroup, calendarDay.key);
        }

        setHoveredDayIndex(dayIndex);
        setRollerHoverGroup(targetGroup);
        lastPaintedPositionRef.current = {
          employeeIndex,
          dayIndex
        };
        return;
      }

      if (isWeekendCell) {
        hideHoverIndicator();
        return;
      }

      if (previousPosition) {
        const deltaEmployee = employeeIndex - previousPosition.employeeIndex;
        const deltaDay = dayIndex - previousPosition.dayIndex;
        const steps = Math.max(Math.abs(deltaEmployee), Math.abs(deltaDay));

        for (let step = 1; step < steps; step++) {
          const interpolatedEmployeeIndex = Math.round(
            previousPosition.employeeIndex + (deltaEmployee * step) / steps
          );
          const interpolatedDayIndex = Math.round(
            previousPosition.dayIndex + (deltaDay * step) / steps
          );

          const intermediateEmployee = filteredEmployees[interpolatedEmployeeIndex];
          const intermediateDay = calendarDays[interpolatedDayIndex];

          if (!intermediateEmployee || !intermediateDay || intermediateDay.isWeekend) {
            continue;
          }

          applyStatusToCell(intermediateEmployee.id, intermediateDay.key);
        }
      }

      applyStatusToCell(employeeId, dayKey);
      positionHoverIndicator(cellElement, {
        employeeId,
        dayKey,
        isWeekend: isWeekendCell,
        employeeIndex,
        dayIndex
      });

      lastPaintedPositionRef.current = {
        employeeIndex,
        dayIndex
      };
    };

    window.addEventListener('mousemove', handleMouseMove);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [applyMarkerToCell, applyStatusToCell, applyStatusToGroup, calendarDays, filteredEmployees, hideHoverIndicator, isMouseDown, positionHoverIndicator, selectedMarker, selectedStatus, selectedTool]);

  const getStatusColor = (statusId: string) => {
    return statusTypes.find(s => s.id === statusId)?.color || '#9CA3AF';
  };

  const getConsecutiveGroups = useCallback(
    (employeeId: string) => buildConsecutiveStatusGroups(calendarDays, scheduleData, employeeId),
    [calendarDays, scheduleData],
  );

  const getVerticalTagGroups = useCallback(
    (column: string, employeeList = filteredEmployees) =>
      buildVerticalTagGroups(column, employeeList, tagData),
    [filteredEmployees, tagData],
  );

  if (tenantLoading) {
    return <SchedulerStateScreen mode="loading" />;
  }

  if (tenantError) {
    return <SchedulerStateScreen mode="error" message={tenantError} />;
  }

  const activeTagPopoverTags = tagPopoverTarget
    ? tagsByTypeId.get(tagPopoverTarget.tagTypeId) ?? []
    : [];
  const activeTagPopoverSelection =
    tagPopoverTarget && tagData[tagPopoverTarget.employeeId]
      ? tagData[tagPopoverTarget.employeeId]?.[tagPopoverTarget.tagTypeId] ?? null
      : null;
  const activeTagPopoverType = tagPopoverTarget
    ? tagTypeLookup.get(tagPopoverTarget.tagTypeId)
    : null;

  return (
    <div className="h-screen bg-gray-50 overflow-hidden flex flex-col">
      <TagAssignmentPopover
        open={isTagPopoverOpen}
        position={tagPopoverPosition}
        target={tagPopoverTarget}
        popoverRef={tagPopoverRef}
        title={activeTagPopoverType?.name ?? 'Tags'}
        subtitle={
          tagPopoverTarget
            ? employeeLookup.get(tagPopoverTarget.employeeId)?.name ?? 'Team member'
            : 'Team member'
        }
        tags={activeTagPopoverTags}
        selection={activeTagPopoverSelection}
        loading={tagPopoverLoading}
        error={tagPopoverError}
        onSelectTag={handleSelectTag}
        onClearTag={() => void handleClearTag()}
        newTagName={newTagName}
        onChangeNewTagName={event => setNewTagName(event.target.value)}
        onNewTagKeyDown={handleNewTagKeyDown}
        newTagColor={newTagColor}
        newTagColorButtonRef={newTagColorButtonRef}
        onToggleNewTagColorPopover={handleToggleNewTagColorPopover}
        onCreateTag={() => void handleCreateTag()}
        isNewTagColorPickerOpen={isNewTagColorPickerOpen}
        newTagColorPopoverPosition={newTagColorPopoverPosition}
        newTagColorPopoverRef={newTagColorPopoverRef}
        onSelectNewTagColor={color => {
          setNewTagColor(color);
          setIsNewTagColorPickerOpen(false);
          setNewTagColorPopoverPosition(null);
        }}
      />

      <SchedulerHeaderModals
        user={user}
        isAuthOpen={isAuthOpen}
        setIsAuthOpen={setIsAuthOpen}
        isAccountOpen={isAccountOpen}
        setIsAccountOpen={setIsAccountOpen}
        isManageAccessOpen={isManageAccessOpen}
        setIsManageAccessOpen={setIsManageAccessOpen}
        companyId={companyId}
        activeCompanyName={activeCompany?.name ?? 'Workspace'}
      />

      <SchedulerToolbar
        selectedTool={selectedTool}
        selectTool={selectTool}
        selectedSortColumn={selectedSortColumn}
        companyId={companyId}
        addStatusButtonRef={addStatusButtonRef}
        isAddStatusOpen={isAddStatusOpen}
        addStatusPosition={addStatusPosition}
        handleOpenAddStatus={handleOpenAddStatus}
        handleCloseAddStatus={handleCloseAddStatus}
        newStatusName={newStatusName}
        setNewStatusName={setNewStatusName}
        newStatusColor={newStatusColor}
        setNewStatusColor={setNewStatusColor}
        newStatusEmoji={newStatusEmoji}
        setNewStatusEmoji={setNewStatusEmoji}
        isSavingStatus={isSavingStatus}
        statusFormError={statusFormError}
        handleApplyNewStatus={handleApplyNewStatus}
        colorPickerButtonRef={colorPickerButtonRef}
        emojiPickerButtonRef={emojiPickerButtonRef}
        isColorPickerOpen={isColorPickerOpen}
        isEmojiPickerOpen={isEmojiPickerOpen}
        handleToggleColorPopover={handleToggleColorPopover}
        handleToggleEmojiPopover={handleToggleEmojiPopover}
        colorPopoverPosition={colorPopoverPosition}
        emojiPopoverPosition={emojiPopoverPosition}
        colorPopoverRef={colorPopoverRef}
        emojiPopoverRef={emojiPopoverRef}
        closeColorPopover={closeColorPopover}
        closeEmojiPopover={closeEmojiPopover}
        selectedEmojiOptions={selectedEmojiOptions}
        paletteStatuses={paletteStatuses}
        selectedMarker={selectedMarker}
        selectedStatus={selectedStatus}
        selectStatus={selectStatus}
        selectMarker={selectMarker}
      />
      {/* Main Content Area */}
      <div className="flex-1 overflow-hidden p-6 min-h-0">
        <SchedulerMainTable
          companyId={companyId}
          companies={companies}
          setCompanyId={setCompanyId}
          handleCreateCompany={handleCreateCompany}
          user={user}
          isReportFilterDirty={isReportFilterDirty}
          isReportFilterOpen={isReportFilterOpen}
          setIsReportFilterOpen={setIsReportFilterOpen}
          scaleValue={scaleValue}
          tagColumns={tagColumns}
          tagTypeLookup={tagTypeLookup}
          tagsByTypeId={tagsByTypeId}
          selectedSortColumn={selectedSortColumn}
          selectSortColumn={selectSortColumn}
          isAddingEmployee={isAddingEmployee}
          newEmployeeInputRef={newEmployeeInputRef}
          newEmployeeName={newEmployeeName}
          isCreatingEmployee={isCreatingEmployee}
          setNewEmployeeName={setNewEmployeeName}
          handleNewEmployeeKeyDown={handleNewEmployeeKeyDown}
          setIsAddingEmployee={setIsAddingEmployee}
          setEditingEmployeeId={setEditingEmployeeId}
          setEditingName={setEditingName}
          calendarHeaderRef={calendarHeaderRef}
          calendarPixelWidth={calendarPixelWidth}
          calendarDays={calendarDays}
          isTodayDay={isTodayDay}
          tableViewportRef={tableViewportRef}
          tableViewportMaxHeight={tableViewportMaxHeight}
          tableScaledHeight={tableScaledHeight}
          scaledTableRef={scaledTableRef}
          getVerticalTagGroups={getVerticalTagGroups}
          statusTypes={statusTypes}
          getStatusColor={getStatusColor}
          filteredEmployees={filteredEmployees}
          openTagPopover={openTagPopover}
          tagData={tagData}
          tagPopoverTarget={tagPopoverTarget}
          selectedEmployee={selectedEmployee}
          setSelectedEmployee={setSelectedEmployee}
          hoveredEmployee={hoveredEmployee}
          setHoveredEmployee={setHoveredEmployee}
          editingEmployeeId={editingEmployeeId}
          editingInputRef={editingInputRef}
          editingName={editingName}
          pendingEmployeeId={pendingEmployeeId}
          handleEditKeyDown={handleEditKeyDown}
          tableScale={tableScale}
          softDeleteEmployee={softDeleteEmployee}
          calendarRef={calendarRef}
          clearHoverIndicator={clearHoverIndicator}
          monthSegments={monthSegments}
          calendarBodyRef={calendarBodyRef}
          hoverIndicatorRef={hoverIndicatorRef}
          getConsecutiveGroups={getConsecutiveGroups}
          scheduleData={scheduleData}
          selectedTool={selectedTool}
          hoveredDayIndex={hoveredDayIndex}
          rollerHoverGroup={rollerHoverGroup}
          employeeMarkers={employeeMarkers}
          handleCellMouseDown={handleCellMouseDown}
          handleCellMouseEnter={handleCellMouseEnter}
          handleCellMouseLeave={handleCellMouseLeave}
          handleCellMouseUp={handleCellMouseUp}
        />
        {/* Reports Section */}
        <ReportsSummary
          paletteStatuses={paletteStatuses}
          employees={filteredEmployees}
          computeEmployeeReportStats={computeEmployeeReportStats}
          reportStartDate={reportStartDate}
          reportEndDate={reportEndDate}
          onChangeReportStartDate={setReportStartDate}
          onChangeReportEndDate={setReportEndDate}
          onQuickRange={handleQuickReportRange}
          filterIsDirty={isReportFilterDirty}
          filterIsOpen={isReportFilterOpen}
          onOpenFilter={() => setIsReportFilterOpen(true)}
        />
      </div>

      <ReportFilterModal
        open={isReportFilterOpen}
        onOpenChange={setIsReportFilterOpen}
        tagTypes={tagTypes}
        filterTagsByTypeId={filterTagsByTypeId}
        reportTagFilters={reportTagFilters}
        onToggleTag={handleToggleTagFilterChip}
        onSelectAll={handleSelectAllTagsForType}
        onDisableAll={handleDisableAllTagsForType}
      />

      <SchedulerEditStatusesModal
        open={isEditStatusesOpen}
        onDismiss={handleDismissEditStatuses}
        statuses={statuses}
        selectedEditStatusId={selectedEditStatusId}
        onSelectEditStatus={handleSelectEditStatus}
        selectedEditStatus={selectedEditStatus}
        editStatusName={editStatusName}
        setEditStatusName={setEditStatusName}
        editColorPickerButtonRef={editColorPickerButtonRef}
        isEditColorPickerOpen={isEditColorPickerOpen}
        onToggleEditColorPopover={handleToggleEditColorPopover}
        editStatusColor={editStatusColor}
        editEmojiPickerButtonRef={editEmojiPickerButtonRef}
        isEditEmojiPickerOpen={isEditEmojiPickerOpen}
        onToggleEditEmojiPopover={handleToggleEditEmojiPopover}
        editStatusEmoji={editStatusEmoji}
        editStatusFormError={editStatusFormError}
        isSavingEditStatus={isSavingEditStatus}
        onDeleteEditStatus={handleDeleteEditStatus}
        onHideOrUnhideStatus={handleHideOrUnhideStatus}
        editStatusDeletedAt={editStatusDeletedAt}
        isEditStatusDirty={isEditStatusDirty}
        onCancelEditStatus={handleCancelEditStatus}
        onApplyEditStatus={handleApplyEditStatus}
        tagTypes={tagTypes}
        selectedTagTypeId={selectedTagTypeId}
        onSelectTagType={handleSelectTagType}
        isAddingTagType={isAddingTagType}
        newTagTypeName={newTagTypeName}
        setNewTagTypeName={setNewTagTypeName}
        onTagTypeKeyDown={handleTagTypeKeyDown}
        onAddTagType={handleAddTagType}
        isSavingTagType={isSavingTagType}
        setIsAddingTagType={setIsAddingTagType}
        setTagTypeFormError={setTagTypeFormError}
        tagTypeFormError={tagTypeFormError}
        selectedTagType={selectedTagType}
        onDeleteTagType={handleDeleteTagType}
        isRenamingTagType={isRenamingTagType}
        editTagTypeName={editTagTypeName}
        setEditTagTypeName={setEditTagTypeName}
        onApplyRenameTagType={handleApplyRenameTagType}
        onCancelRenameTagType={handleCancelRenameTagType}
        setIsRenamingTagType={setIsRenamingTagType}
        activeTagTypeTags={activeTagTypeTags}
        tagDrafts={tagDrafts}
        setTagDrafts={setTagDrafts}
        tagSavingId={tagSavingId}
        tagDeletingId={tagDeletingId}
        onTagKeyDown={handleTagKeyDown}
        onApplyTagEdit={handleApplyTagEdit}
        onCancelTagEdit={handleCancelTagEdit}
        onDeleteTag={handleDeleteTag}
        openTagColorPicker={openTagColorPicker}
        newTagRowName={newTagRowName}
        setNewTagRowName={setNewTagRowName}
        newTagRowColor={newTagRowColor}
        tagFormError={tagFormError}
        onCreateTagRow={handleCreateTagRow}
        tagColorPicker={tagColorPicker}
        editColorPopoverPosition={editColorPopoverPosition}
        editColorPopoverRef={editColorPopoverRef}
        setEditStatusColor={setEditStatusColor}
        closeEditColorPopover={closeEditColorPopover}
        tagColorPopoverRef={tagColorPopoverRef}
        closeTagColorPicker={closeTagColorPicker}
        setNewTagRowColor={setNewTagRowColor}
        editEmojiPopoverPosition={editEmojiPopoverPosition}
        editEmojiPopoverRef={editEmojiPopoverRef}
        selectedEmojiOptions={selectedEmojiOptions}
        setEditStatusEmoji={setEditStatusEmoji}
        closeEditEmojiPopover={closeEditEmojiPopover}
      />
    </div>
  );
}
