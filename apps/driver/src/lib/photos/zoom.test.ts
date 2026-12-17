import { describe, expect, it } from 'vitest';
import { pinchZoom, ZOOM_STEPS } from './zoom';

describe('pinchZoom (배율)', () => {
  it('손가락을 두 배로 벌리면 배율도 두 배', () => expect(pinchZoom(1, 100, 200)).toBeCloseTo(2));
  it('오므리면 0.5배까지 줄어든다', () => {
    expect(pinchZoom(1, 100, 70)).toBeCloseTo(0.7);
    expect(pinchZoom(1, 100, 10)).toBe(0.5);
  });
  it('10배를 넘지 않는다', () => expect(pinchZoom(4, 100, 500)).toBe(10));
  it('처음 거리가 0이면 그대로', () => expect(pinchZoom(2, 0, 50)).toBe(2));
});

it('버튼 배율은 0.5·1·2·4', () => expect(ZOOM_STEPS).toEqual([0.5, 1, 2, 4]));
