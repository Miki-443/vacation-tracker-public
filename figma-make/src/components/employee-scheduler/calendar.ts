// Generate calendar days from Jan 1 2025 to Dec 31 2026
export const generateCalendarDays = () => {
  const days = [];
  const startDate = new Date(2025, 0, 1); // Jan 1 2025
  const endDate = new Date(2026, 11, 31); // Dec 31 2026

  for (
    let date = new Date(startDate);
    date <= endDate;
    date.setDate(date.getDate() + 1)
  ) {
    const dayOfWeek = date.getDay(); // 0 = Sunday, 6 = Saturday
    days.push({
      date: new Date(date),
      dayNumber: date.getDate(),
      month: date.getMonth(),
      year: date.getFullYear(),
      monthName: date.toLocaleDateString('en', { month: 'long' }),
      monthLabel: date.toLocaleDateString('en', { month: 'short' }).toUpperCase(),
      shortYear: date.getFullYear().toString().slice(-2),
      key: `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`,
      isFirstOfMonth: date.getDate() === 1,
      isWeekend: dayOfWeek === 0 || dayOfWeek === 6, // Sunday or Saturday
    });
  }

  return days;
};

export type CalendarDay = ReturnType<typeof generateCalendarDays>[number];

// Normalize Supabase `date` strings so they align with the calendar key format
export const toCalendarDayKey = (dateString: string): string | null => {
  const [ymd] = dateString.split('T');

  if (!ymd) {
    return null;
  }

  const [yearString, monthString, dayString] = ymd.split('-');
  const year = Number(yearString);
  const month = Number(monthString);
  const day = Number(dayString);

  if (Number.isNaN(year) || Number.isNaN(month) || Number.isNaN(day)) {
    return null;
  }

  return `${year}-${month - 1}-${day}`;
};

