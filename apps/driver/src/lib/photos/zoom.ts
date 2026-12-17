// 카메라 zoom 값 = 배율 그대로 (patches/expo-camera: 안드로이드에서 휴대폰이 되는 범위로 자름)
// shortcut: 아이폰은 아직 0~1 비율로 받는다, 아이폰 낼 때 맞추기
export const ZOOM_STEPS = [0.5, 1, 2, 4];

/** 두 손가락 사이 거리가 처음보다 몇 배 됐는지만큼 배율을 바꾼다 (0.5~10배) */
export function pinchZoom(startZoom: number, startDist: number, dist: number) {
  if (startDist <= 0) return startZoom;
  return Math.min(10, Math.max(0.5, startZoom * (dist / startDist)));
}
