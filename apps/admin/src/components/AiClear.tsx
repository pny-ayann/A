'use client';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { clearAiWarning } from '@/app/(staff)/orders/[id]/actions';

/** 휴대폰 AI 경고가 틀렸을 때 관제가 그 칸을 통과시킨다 (기사님 화면 빨간 칸이 풀림) */
export function AiClear({ orderId, photoId }: { orderId: string; photoId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="text-center">
      <button type="button" disabled={pending}
        className="mt-1 rounded border border-red-300 px-2 py-0.5 text-xs text-red-700 hover:bg-red-50 disabled:opacity-50"
        onClick={() => start(async () => {
          const r = await clearAiWarning(orderId, photoId);
          setMsg(r.ok ? null : r.message);
          if (r.ok) router.refresh();
        })}>
        AI 경고 풀기
      </button>
      {msg && <p className="text-xs text-red-700">{msg}</p>}
    </div>
  );
}
