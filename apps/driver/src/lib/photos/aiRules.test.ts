import { describe, expect, test } from 'vitest';
import { aiReasons, carWarning } from './aiRules';

describe('차 잘림 판단', () => {
  test('물체를 못 찾으면 차 안 보임', () => expect(carWarning(null, 1000, 800)).toBe('no_car'));
  test('가운데 차는 통과', () => expect(carWarning({ x: 100, y: 100, width: 800, height: 600 }, 1000, 800)).toBeNull());
  test('왼쪽 가장자리에 닿으면 잘림', () => expect(carWarning({ x: 20, y: 100, width: 500, height: 600 }, 1000, 800)).toBe('car_cut'));
  test('오른쪽 끝에 닿으면 잘림', () => expect(carWarning({ x: 490, y: 100, width: 500, height: 600 }, 1000, 800)).toBe('car_cut'));
  test('아래에 닿으면 잘림', () => expect(carWarning({ x: 100, y: 190, width: 600, height: 600 }, 1000, 800)).toBe('car_cut'));
});

test('안 풀린 차 사진 경고만 칸별로', () => {
  expect(aiReasons([
    { phase: 'pickup', slot: 'front', ai_warning: 'car_cut', ai_cleared_at: null },
    { phase: 'pickup', slot: 'back', ai_warning: 'no_car', ai_cleared_at: '2026-11-29T00:00:00Z' },
    { phase: 'dropoff', slot: 'left', ai_warning: null, ai_cleared_at: null },
    { phase: 'extra', slot: null, ai_warning: 'car_cut', ai_cleared_at: null },
  ])).toEqual({ pickup: { front: '차 잘림' }, dropoff: {} });
});

describe('사진 크기가 이상할 때', () => {
  test('크기를 모르면(0) 검사 안 함', () => expect(carWarning({ x: 10, y: 10, width: 50, height: 50 }, 0, 0)).toBeNull());
  test('세로 사진 크기가 뒤바뀌어 와도 상자가 맞으면 돌려서 판단', () =>
    expect(carWarning({ x: 100, y: 100, width: 600, height: 800 }, 1000, 800)).toBeNull());
});
