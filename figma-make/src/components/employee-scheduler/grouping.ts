import type { BootstrapEmployee } from '../../../../hooks/useBootstrapTenant';
import type { CalendarDay } from './calendar';
import type {
  HorizontalStatusGroup,
  ScheduleMatrix,
  VerticalStatusGroup,
} from './schedulerTypes';

export function buildConsecutiveStatusGroups(
  calendarDays: CalendarDay[],
  scheduleData: ScheduleMatrix,
  employeeId: string,
): HorizontalStatusGroup[] {
  const groups: HorizontalStatusGroup[] = [];
  let currentGroup: HorizontalStatusGroup | null = null;

  for (let index = 0; index < calendarDays.length; index += 1) {
    const day = calendarDays[index];
    const status = scheduleData[employeeId]?.[day.key];

    if (status && !day.isWeekend) {
      if (currentGroup && currentGroup.statusId === status) {
        currentGroup.dayKeys.push(day.key);
        currentGroup.endIndex = index;
      } else {
        if (currentGroup && currentGroup.dayKeys.length > 1) {
          groups.push(currentGroup);
        }
        currentGroup = {
          startIndex: index,
          endIndex: index,
          statusId: status,
          dayKeys: [day.key],
        };
      }
      continue;
    }

    if (currentGroup && currentGroup.dayKeys.length > 1) {
      groups.push(currentGroup);
    }
    currentGroup = null;
  }

  if (currentGroup && currentGroup.dayKeys.length > 1) {
    groups.push(currentGroup);
  }

  return groups;
}

export function buildVerticalTagGroups(
  column: string,
  employeeList: BootstrapEmployee[],
  tagData: Record<string, Record<string, string | null>>,
): VerticalStatusGroup[] {
  const groups: VerticalStatusGroup[] = [];
  let currentGroup: VerticalStatusGroup | null = null;

  for (let index = 0; index < employeeList.length; index += 1) {
    const employee = employeeList[index];
    const status = tagData[employee.id]?.[column];

    if (status) {
      if (currentGroup && currentGroup.statusId === status) {
        currentGroup.employeeIds.push(employee.id);
        currentGroup.endEmployeeIndex = index;
      } else {
        if (currentGroup && currentGroup.employeeIds.length > 1) {
          groups.push(currentGroup);
        }
        currentGroup = {
          startEmployeeIndex: index,
          endEmployeeIndex: index,
          statusId: status,
          employeeIds: [employee.id],
        };
      }
      continue;
    }

    if (currentGroup && currentGroup.employeeIds.length > 1) {
      groups.push(currentGroup);
    }
    currentGroup = null;
  }

  if (currentGroup && currentGroup.employeeIds.length > 1) {
    groups.push(currentGroup);
  }

  return groups;
}
