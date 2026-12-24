/** 글씨 크기 설정: 작게·보통·크게. 휴대폰에 저장된다 */
export const TEXT_SIZES = { small: { label: '작게', scale: 0.85 }, normal: { label: '보통', scale: 1 }, large: { label: '크게', scale: 1.2 } } as const;
export type TextSize = keyof typeof TEXT_SIZES;

/** 저장된 값이 없거나 이상하면 보통 */
export const parseTextSize = (raw: string | null): TextSize => (raw !== null && Object.hasOwn(TEXT_SIZES, raw) ? raw as TextSize : 'normal');

/** 글자 크기와 줄 높이만 배율대로 바꾼다. 둘 다 없으면(바깥 글자를 물려받으면) 그대로 */
export function scaleText<T extends { fontSize?: number; lineHeight?: number }>(style: T, scale: number): T {
  if (scale === 1) return style;
  return {
    ...style,
    ...(style.fontSize !== undefined && { fontSize: style.fontSize * scale }),
    ...(style.lineHeight !== undefined && { lineHeight: style.lineHeight * scale }),
  };
}
