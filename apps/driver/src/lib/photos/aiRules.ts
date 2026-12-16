// 휴대폰 AI 결과를 판단하는 규칙 (AI 자체는 ai.ts, 실제 휴대폰에서만)
export type AiWarning = 'car_cut' | 'no_car';

/** AI로 검사하는 차 사진 칸 (계기판·차키·추가 사진은 안 함) */
export const AI_CHECK_SLOTS: readonly string[] = ['front', 'back', 'left', 'right'];

export const AI_LABEL: Record<AiWarning, string> = { car_cut: '차 잘림', no_car: '차 안 보임' };
export const AI_QUESTION: Record<AiWarning, string> = {
  car_cut: '차가 잘린 것 같아요. 다시 찍을까요?',
  no_car: '차가 안 보여요. 다시 찍을까요?',
};

type Box = { x: number; y: number; width: number; height: number };

/** 가장 큰 물체 상자가 사진 가장자리(margin 비율 안쪽)에 닿으면 잘림, 상자가 없으면 차 안 보임 */
export function carWarning(box: Box | null, imgW: number, imgH: number, margin = 0.04): AiWarning | null {
  if (!box) return 'no_car';
  if (imgW <= 0 || imgH <= 0) return null; // 크기를 모르면 판단 못 함 (통과)
  // AI 상자는 똑바로 세운 사진 기준. 세로 사진 크기가 가로세로 뒤바뀌어 왔으면 돌려서 본다
  const over = box.x + box.width > imgW || box.y + box.height > imgH;
  if (over && box.x + box.width <= imgH && box.y + box.height <= imgW) [imgW, imgH] = [imgH, imgW];
  const mx = imgW * margin, my = imgH * margin;
  const cut = box.x <= mx || box.y <= my || box.x + box.width >= imgW - mx || box.y + box.height >= imgH - my;
  return cut ? 'car_cut' : null;
}

type Row = { phase: string; slot: string | null; ai_warning: string | null; ai_cleared_at: string | null };

/** 관제가 아직 안 푼 AI 경고를 단계·칸별 이름으로 (기사 화면 빨간 칸) */
export function aiReasons(rows: Row[]): { pickup: Record<string, string>; dropoff: Record<string, string> } {
  const out = { pickup: {} as Record<string, string>, dropoff: {} as Record<string, string> };
  for (const r of rows) {
    if (!r.slot || !r.ai_warning || r.ai_cleared_at || (r.phase !== 'pickup' && r.phase !== 'dropoff')) continue;
    out[r.phase][r.slot] = AI_LABEL[r.ai_warning as AiWarning] ?? r.ai_warning;
  }
  return out;
}
