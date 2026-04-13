type SchedulerStateScreenProps = {
  mode: 'loading' | 'error';
  message?: string;
};

export function SchedulerStateScreen({ mode, message }: SchedulerStateScreenProps) {
  if (mode === 'loading') {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <span className="text-sm text-gray-500">Loading workspace data...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-6 text-center">
      <span className="text-sm text-red-600">Unable to load workspace data. {message}</span>
    </div>
  );
}
