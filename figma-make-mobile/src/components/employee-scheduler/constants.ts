export const statusColorOptions = [
  '#0EA5E9',
  '#22C55E',
  '#F59E0B',
  '#EF4444',
  '#A855F7',
  '#6366F1',
  '#10B981',
  '#F97316',
  '#F472B6',
  '#1E3A8A',
  '#0F766E',
  '#8B5CF6',
  '#FACC15',
  '#14B8A6',
  '#FB7185',
  '#6B7280',
];

export const TAG_CELL_SIZE = 32;
export const TAG_CELL_STRIDE = TAG_CELL_SIZE;
export const TAG_ITEM_DIAMETER = 28;
export const TAG_ITEM_INSET = (TAG_CELL_SIZE - TAG_ITEM_DIAMETER) / 2;
export const TAG_TEXT_LINE_HEIGHT = 10;
export const TAG_LABEL_TOP_OFFSET = Math.max(
  0,
  Math.floor((TAG_ITEM_DIAMETER - TAG_TEXT_LINE_HEIGHT) / 2)
);

export const emojiPalette = [
  { value: '🤧' },
  { value: '💊' },
  { value: '😴' },
  { value: '🏖' },
  { value: '🧠' },
  { value: '🔌' },
  { value: '🏆' },
  { value: '💍' },
  { value: '🎁' },
  { value: '🎉' },
  { value: '🍾' },
  { value: '👶' },
  { value: '✅' },
  { value: '⚠️' },
  { value: '🚫' },
  { value: '📅' },
  { value: '⚙️' },
  { value: '💸' },
  { value: '✈️' },
  { value: '🚅' },
  { value: '🛄' },
  { value: '🛎' },
  { value: '💼' },
  { value: '💄' },
  { value: '🚬' },
  { value: '💀' },
  { value: '🚨' },
  { value: '🩼' },
  { value: '🚔' },
  { value: '🌪' },
  { value: '🙏' },
  { value: '☦️' },
  { value: '✝️' },
  { value: '✡️' },
  { value: '☪️' },
  { value: '🕉' },
];

export type MarkerType = 'birthday' | 'first_day';

export const markerPalette: Array<{ id: MarkerType; label: string; color: string }> = [
  { id: 'birthday', label: 'Birthday', color: '#EC4899' },
  { id: 'first_day', label: 'First Day', color: '#22D3EE' },
];

export const POPOVER_Z = 1500;
export const REPORT_FILTER_STORAGE_PREFIX = 'report-tag-filters';

export type TagFilterSelection = Record<string, Set<string>>;

export const getEmptyTagIdForType = (tagTypeId: string) => `__empty__${tagTypeId}`;

export const scaleOptions = ['50', '65', '75', '85', '100'] as const;
export const CALENDAR_CELL_WIDTH = 32;
export const STATUS_CIRCLE_SIZE = 28;
export const STATUS_HORIZONTAL_INSET = (CALENDAR_CELL_WIDTH - STATUS_CIRCLE_SIZE) / 2;

export const Z_LAYERS = {
  monthOverlay: 10,
  calendarHeader: 20,
  today: 25,
  status: 30,
  marker: 45,
  hover: 40,
} as const;
