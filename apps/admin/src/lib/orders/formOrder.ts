import type { SupabaseClient } from '@supabase/supabase-js';

type Row = { id: string; seq: number; title: string };

/** seq 순으로 정렬된 줄에 1번부터 번호·이름(양식N)을 다시 매긴다. 바뀐 줄만 돌려준다 */
export function renumberPlan(rows: Row[]): Row[] {
  return rows.map((r, i) => ({ id: r.id, seq: i + 1, title: `양식${i + 1}` }))
    .filter((u, i) => rows[i]!.seq !== u.seq || rows[i]!.title !== u.title);
}

/** 캐피탈 회사 하나의 예시·빈 양식을 순서대로 양식1, 양식2… 로 맞춘다 (올리기·지우기·순서 바꾼 뒤 부른다) */
export async function renumber(supabase: SupabaseClient, table: 'capital_examples' | 'capital_forms', companyId: string) {
  const { data, error } = await supabase.from(table).select('id, seq, title').eq('company_id', companyId).order('seq');
  if (error) return { error };
  for (const u of renumberPlan((data ?? []) as Row[])) {
    const r = await supabase.from(table).update({ seq: u.seq, title: u.title }).eq('id', u.id);
    if (r.error) return { error: r.error };
  }
  return { error: null };
}
