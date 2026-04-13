import type { ReactElement } from 'react';

import { TAG_TEXT_LINE_HEIGHT } from './constants';

const graphemeSegmenter =
  typeof Intl !== 'undefined' && 'Segmenter' in Intl
    ? new Intl.Segmenter('en', { granularity: 'grapheme' })
    : null;

const splitTagLabel = (value: string) => {
  if (!value) return [] as string[];

  if (graphemeSegmenter) {
    return Array.from(graphemeSegmenter.segment(value), segment => segment.segment);
  }

  return Array.from(value);
};

export const renderTagLabel = (
  label: string,
  availableHeight: number
): ReactElement | null => {
  const glyphs = splitTagLabel(label.trim());

  if (glyphs.length === 0 || availableHeight <= 0) {
    return null;
  }

  if (glyphs.length <= 3) {
    const text = glyphs.slice(0, 3).join('');

    return (
      <span className="text-[10px] font-semibold leading-[12px] tracking-tight text-white">
        {text}
      </span>
    );
  }

  const maxLines = Math.max(1, Math.floor(availableHeight / TAG_TEXT_LINE_HEIGHT));
  const lines = glyphs.slice(0, maxLines);

  return (
    <div className="flex flex-col items-center text-[9px] font-semibold leading-[10px] tracking-tight text-white">
      {lines.map((glyph, index) => (
        <span key={`${glyph}-${index}`} className="truncate max-w-[24px]">
          {glyph}
        </span>
      ))}
    </div>
  );
};

