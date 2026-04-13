export type StatusDefinition = {
  id: string;
  label: string;
  emoji: string;
  color: string;
  deletedAt?: string | null;
};

export type ScheduleMatrix = Record<string, Record<string, string | null>>;

export type HorizontalStatusGroup = {
  startIndex: number;
  endIndex: number;
  statusId: string;
  dayKeys: string[];
};

export type VerticalStatusGroup = {
  startEmployeeIndex: number;
  endEmployeeIndex: number;
  statusId: string;
  employeeIds: string[];
};

export type EmployeeMarkerEntry = {
  birthday: Set<string>;
  firstDay: Set<string>;
  firstDayStart: Date | null;
};

export type MonthSegment = {
  key: string;
  label: string;
  startIndex: number;
  dayCount: number;
};
