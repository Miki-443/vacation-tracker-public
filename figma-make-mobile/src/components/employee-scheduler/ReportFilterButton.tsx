import { Filter } from 'lucide-react';

import { Button } from '../ui/button';

export function ReportFilterButton({
  isDirty,
  isOpen,
  onOpen,
  className = '',
}: {
  isDirty: boolean;
  isOpen: boolean;
  onOpen: () => void;
  className?: string;
}) {
  const baseClass = 'h-8 px-3 transition-colors';
  const dirtyStyle = isDirty
    ? {
        backgroundColor: '#000000',
        color: '#ffffff',
        borderColor: '#000000',
      }
    : undefined;

  return (
    <Button
      size="sm"
      variant="outline"
      className={`${baseClass} ${className}`}
      style={dirtyStyle}
      onClick={onOpen}
      aria-pressed={isOpen}
      aria-haspopup="dialog"
    >
      <Filter className="w-4 h-4 mr-1" />
      Filter
    </Button>
  );
}

