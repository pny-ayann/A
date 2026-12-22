// 출금 자동 송금. 기사 앱이 request_withdrawal 직후 { id }로 부른다.
// 1) 부른 기사의 로그인으로 그 신청이 본인 것인지 본다 (RLS)  2) claim_auto_withdrawal: 안전장치 통과 시 'sending'
// 3) 은행 송금  4) finish_auto_withdrawal. 안전장치에 걸리면 관제 승인 대기로 남는다.
// 지금은 가짜 은행(PAYOUT_MODE 없음 = fake): 계좌번호에 '실패'가 있으면 실패, 아니면 성공.
// shortcut: 진짜 은행이 응답 없이 끊기면 'sending'으로 남긴다(보냈는지 모르니 되돌리지 않음). 지급대행 계약 때 거래 조회 API로 마무리하게 바꾼다.

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const URL_ = Deno.env.get('SUPABASE_URL') ?? '';
const ANON = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

async function rest(path: string, auth: string, apikey: string, body?: unknown) {
  const res = await fetch(`${URL_}/rest/v1/${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { apikey, Authorization: auth, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path} ${res.status} ${await res.text()}`);
  return res.json();
}
const asServer = (fn: string, args: unknown) => rest(`rpc/${fn}`, `Bearer ${SERVICE}`, SERVICE, args);

type Req = { id: string; amount: number; bank: string; number: string; holder: string };

async function sendMoney(r: Req): Promise<{ ok: boolean; ref: string | null; reason: string | null }> {
  // 가짜 은행: 계약 뒤 지급대행 API 호출로 바꾼다
  if (r.number.includes('실패')) return { ok: false, ref: null, reason: '계좌번호 오류 (시험)' };
  return { ok: true, ref: `FAKE-${crypto.randomUUID()}`, reason: null };
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'POST만 돼요.' }, 405);
  const body = await req.json().catch(() => null) as { id?: unknown } | null;
  const id = typeof body?.id === 'string' ? body.id : null;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return json({ error: 'BAD_ID' }, 400);
  try {
    // 본인 신청인지: 기사 로그인으로 읽어서 보이면 본인 것 (관리자도 보이지만 그건 상관없다)
    const mine = await rest(`withdrawal_requests?id=eq.${id}&select=id`, req.headers.get('Authorization') ?? '', ANON) as unknown[];
    if (mine.length !== 1) return json({ error: 'NOT_FOUND' }, 404);
    const claimed = await asServer('claim_auto_withdrawal', { p_id: id }) as Req | null;
    if (!claimed?.id) return json({ auto: false });
    const sent = await sendMoney(claimed);
    await asServer('finish_auto_withdrawal', { p_id: id, p_ok: sent.ok, p_ref: sent.ref, p_reason: sent.reason });
    return json({ auto: true, ok: sent.ok });
  } catch (e) {
    console.error(`[payout] ${e instanceof Error ? e.message : 'error'}`);
    return json({ error: 'PAYOUT_FAILED' }, 502);
  }
});
