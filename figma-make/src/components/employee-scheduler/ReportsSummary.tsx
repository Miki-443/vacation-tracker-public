import { Calendar, Download } from 'lucide-react';

import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { ReportFilterButton } from './ReportFilterButton';

type ReportQuickRange = 'last365' | 'ytd' | 'thisYear' | 'thisMonth' | 'prevMonth';

type PaletteStatus = {
  id: string;
  label: string;
  emoji: string;
};

type ReportEmployee = {
  id: string;
  name: string;
};

type EmployeeReportStats = {
  workdays: number;
  weekends: number;
  statusCounts: Record<string, number>;
};

export function ReportsSummary<EmployeeT extends ReportEmployee>({
  paletteStatuses,
  employees,
  computeEmployeeReportStats,
  reportStartDate,
  reportEndDate,
  onChangeReportStartDate,
  onChangeReportEndDate,
  onQuickRange,
  onExport,
  filterIsDirty,
  filterIsOpen,
  onOpenFilter,
}: {
  paletteStatuses: PaletteStatus[];
  employees: EmployeeT[];
  computeEmployeeReportStats: (employee: EmployeeT) => EmployeeReportStats;
  reportStartDate: string;
  reportEndDate: string;
  onChangeReportStartDate: (value: string) => void;
  onChangeReportEndDate: (value: string) => void;
  onQuickRange: (range: ReportQuickRange) => void;
  onExport: () => void;
  filterIsDirty: boolean;
  filterIsOpen: boolean;
  onOpenFilter: () => void;
}) {
  return (
    <div className="flex justify-center mt-6">
      <div className="bg-white border border-gray-300 rounded-2xl overflow-hidden inline-block">
        <div className="px-6 py-4 border-b border-gray-200 bg-gray-50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-gray-600" />
              <span className="font-medium text-gray-700 pr-2">Reports Summary</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-3"
                  onClick={() => onQuickRange('last365')}
                >
                  365-D
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-3"
                  onClick={() => onQuickRange('ytd')}
                >
                  YTD
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-3"
                  onClick={() => onQuickRange('thisYear')}
                >
                  This-Y
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-3"
                  onClick={() => onQuickRange('thisMonth')}
                >
                  This-M
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-8 px-3"
                  onClick={() => onQuickRange('prevMonth')}
                >
                  Prev-M
                </Button>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600">From:</span>
                <Input
                  type="date"
                  value={reportStartDate}
                  onChange={event => onChangeReportStartDate(event.target.value)}
                  className="h-8 w-[150px]"
                />
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm text-gray-600">To:</span>
                <Input
                  type="date"
                  value={reportEndDate}
                  onChange={event => onChangeReportEndDate(event.target.value)}
                  className="h-8 w-[150px]"
                />
              </div>
              <ReportFilterButton
                isDirty={filterIsDirty}
                isOpen={filterIsOpen}
                onOpen={onOpenFilter}
              />
              <Button size="sm" variant="outline" className="h-8" onClick={onExport}>
                <Download className="w-4 h-4 mr-1" />
                Export
              </Button>
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full">
            <thead>
              <tr className="border-b border-gray-200 bg-gray-50">
                <th className="px-4 text-left border-r border-gray-200 h-12" style={{ width: '224px' }}>
                  <span className="font-medium text-gray-700">Team Members</span>
                </th>
                <th className="px-4 text-center border-r border-gray-200 h-12 min-w-[100px]">
                  <span className="font-medium text-gray-700">Workdays</span>
                </th>
                <th className="px-4 text-center border-r border-gray-200 h-12 min-w-[100px]">
                  <span className="font-medium text-gray-700">Weekends</span>
                </th>
                {paletteStatuses.map(status => (
                  <th
                    key={status.id}
                    className="px-4 text-center border-r border-gray-200 last:border-r-0 h-12 min-w-[120px]"
                  >
                    <div className="flex items-center justify-center gap-2">
                      <span className="text-lg">{status.emoji}</span>
                      <span className="font-medium text-gray-700">{status.label}</span>
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {employees.map(employee => {
                const { workdays, weekends, statusCounts } = computeEmployeeReportStats(employee);

                return (
                  <tr
                    key={employee.id}
                    className="border-b border-gray-200 last:border-b-0 hover:bg-gray-50"
                  >
                    <td className="px-4 border-r border-gray-200 h-8" style={{ width: '224px' }}>
                      <span className="block text-sm font-medium text-gray-700 truncate" title={employee.name}>
                        {employee.name}
                      </span>
                    </td>
                    <td className="px-4 text-center border-r border-gray-200 h-8">
                      <span className="text-sm text-gray-700">{workdays}</span>
                    </td>
                    <td className="px-4 text-center border-r border-gray-200 h-8">
                      <span className="text-sm text-gray-500">{weekends}</span>
                    </td>
                    {paletteStatuses.map(status => (
                      <td
                        key={status.id}
                        className="px-4 text-center border-r border-gray-200 last:border-r-0 h-8"
                      >
                        <span className="text-sm text-gray-700">{statusCounts[status.id]}</span>
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
