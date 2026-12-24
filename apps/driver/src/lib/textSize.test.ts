import { expect, test } from 'vitest';
import { parseTextSize, scaleText } from './textSize';

test('저장된 값이 없거나 이상하면 보통', () => {
  expect(parseTextSize('large')).toBe('large');
  expect(parseTextSize(null)).toBe('normal');
  expect(parseTextSize('huge')).toBe('normal');
  expect(parseTextSize('toString')).toBe('normal');
});

test('글자 크기와 줄 높이만 바뀐다', () => {
  expect(scaleText({ fontSize: 20, lineHeight: 30, color: 'red' }, 1.2)).toEqual({ fontSize: 24, lineHeight: 36, color: 'red' });
  const inherit: { color: string; fontSize?: number } = { color: 'red' };
  expect(scaleText(inherit, 1.2)).toEqual({ color: 'red' });
});
