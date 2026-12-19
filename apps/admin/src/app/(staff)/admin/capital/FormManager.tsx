'use client';
import { errorMessage } from '@takson/shared';
import { useCallback, useEffect, useState } from 'react';
import { renumber } from '@/lib/orders/formOrder';
import { browserClient } from '@/lib/supabase/browser';

type Form = { id: string; company_id: string; seq: number; title: string; path: string };

const BUCKET = 'capital-examples';

// 캐피탈 회사 양식은 forms/, 탁송업체 양식은 company-forms/ 아래 (둘 다 company_id 칸이 주인)
const PREFIX = { capital_forms: 'forms', company_forms: 'company-forms', company_examples: 'company-examples' } as const;

/** 빈 양식(출력용 JPG) 올리기·이름·순서·지우기. 기사 앱 '빈 양식 보내기'가 캐피탈 양식 다음 업체 양식 순서로 넘긴다 */
export function FormManager({ table, companyId, label }: { table: keyof typeof PREFIX; companyId: string; label: string }) {
  const supabase = browserClient();
  const [forms, setForms] = useState<Form[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const auto = table === 'capital_forms'; // 캐피탈 양식은 이름을 양식1, 양식2… 로 자동
  const ex = table === 'company_examples';
  const noun = ex ? '예시' : '빈 양식';

  const load = useCallback(async () => {
    const { data } = await supabase.from(table).select('*').eq('company_id', companyId).order('seq');
    const rows = (data ?? []) as Form[];
    setForms(rows);
    if (rows.length) {
      const s = await supabase.storage.from(BUCKET).createSignedUrls(rows.map(r => r.path), 3600);
      const signed = (s.data ?? []) as { path: string | null; signedUrl: string }[];
      setUrls(Object.fromEntries(signed.filter(x => x.signedUrl && x.path).map(x => [x.path!, x.signedUrl])));
    }
  }, [supabase, table, companyId]);

  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => PromiseLike<{ error: { message: string } | null }>) {
    setBusy(true);
    setMsg(null);
    const { error } = await fn();
    const r = !error && auto ? await renumber(supabase, 'capital_forms', companyId) : { error };
    setBusy(false);
    if (r.error) setMsg(errorMessage(r.error.message));
    await load();
  }

  const rename = (f: Form, title: string) => run(() => supabase.from(table).update({ title }).eq('id', f.id));
  const remove = (f: Form) => {
    if (!confirm(`'${f.title}' ${ex ? '예시를' : '빈 양식을'} 지울까요?`)) return;
    void run(async () => {
      const r = await supabase.from(table).delete().eq('id', f.id);
      if (!r.error) await supabase.storage.from(BUCKET).remove([f.path]);
      return r;
    });
  };
  // 위·아래: 이웃과 순서 번호를 맞바꾼다
  const move = (i: number, d: -1 | 1) => {
    const a = forms[i], b = forms[i + d];
    if (!a || !b) return;
    void run(async () => {
      const r = await supabase.from(table).update({ seq: b.seq }).eq('id', a.id);
      return r.error ? r : supabase.from(table).update({ seq: a.seq }).eq('id', b.id);
    });
  };
  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setMsg(null);
    let seq = forms.reduce((m, f) => Math.max(m, f.seq), 0);
    for (const file of Array.from(files)) {
      const path = `${PREFIX[table]}/${companyId}/${crypto.randomUUID()}.jpg`;
      const up = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || 'image/jpeg' });
      if (up.error) { setMsg(errorMessage(up.error.message)); break; }
      const r = await supabase.from(table).insert({ company_id: companyId, seq: ++seq, title: file.name.replace(/\.[^.]+$/, ''), path });
      if (r.error) { setMsg(errorMessage(r.error.message)); break; }
    }
    if (auto) await renumber(supabase, 'capital_forms', companyId);
    setBusy(false);
    await load();
  }

  return (
    <div className="space-y-2 border-t pt-2">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium">{label}</span>
        <label className="inline-block cursor-pointer rounded border px-2 py-1 text-xs hover:bg-slate-50">
          {noun} 올리기
          <input type="file" accept="image/jpeg" multiple className="hidden" disabled={busy}
            onChange={e => { void upload(e.target.files); e.target.value = ''; }} />
        </label>
      </div>
      {msg && <p className="text-sm text-red-700">{msg}</p>}
      {forms.length === 0 && <p className="text-xs text-slate-500">아직 {ex ? '예시가' : '빈 양식이'} 없어요.</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {forms.map((f, i) => (
          <figure key={f.id} className="space-y-1 rounded border p-1">
            {urls[f.path]
              // eslint-disable-next-line @next/next/no-img-element -- 서명 URL
              ? <a href={urls[f.path]} target="_blank" rel="noreferrer"><img src={urls[f.path]} alt={f.title} className="h-40 w-full object-contain bg-slate-50" /></a>
              : <div className="h-40 bg-slate-100" />}
            {auto
              ? <p className="text-xs font-medium">{f.title}</p>
              : <input aria-label="빈 양식 이름" defaultValue={f.title} className="w-full rounded border px-2 py-1 text-xs"
              onBlur={ev => { const t = ev.target.value.trim(); if (t && t !== f.title) void rename(f, t); }} />}
            <div className="flex items-center gap-1 text-xs">
              <span className="text-slate-500">{i + 1}장</span>
              <button type="button" aria-label="앞으로" disabled={busy || i === 0} onClick={() => move(i, -1)} className="ml-auto rounded border px-1 disabled:opacity-30">↑</button>
              <button type="button" aria-label="뒤로" disabled={busy || i === forms.length - 1} onClick={() => move(i, 1)} className="rounded border px-1 disabled:opacity-30">↓</button>
              <button type="button" disabled={busy} onClick={() => remove(f)} className="rounded border border-red-300 px-1 text-red-700">지우기</button>
            </div>
          </figure>
        ))}
      </div>
    </div>
  );
}
