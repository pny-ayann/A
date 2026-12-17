import { useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';

type Shown = Record<string, { takenAt: string; url: string }>;

/** 서버에 올린 칸 사진의 보기 주소 (칸 → 주소). 다시 찍은 칸만 새로 받아 데이터를 아낀다. docs = 서류 사진 */
export function useUploadedPhotos(orderId: string, phase: 'pickup' | 'dropoff' | 'docs', tick: number): Record<string, string> {
  const [shown, setShown] = useState<Shown>({});
  const ref = useRef<Shown>({});

  useEffect(() => {
    let alive = true;
    void (async () => {
      const { data, error } = phase === 'docs'
        ? await supabase.from('order_documents').select('slot, path, taken_at').eq('order_id', orderId)
        : await supabase.from('order_photos').select('slot, path, taken_at')
          .eq('order_id', orderId).eq('phase', phase).not('slot', 'is', null);
      if (error || !alive) return;
      const rows = data as { slot: string; path: string; taken_at: string }[];
      const fresh = rows.filter(r => ref.current[r.slot]?.takenAt !== r.taken_at);
      if (fresh.length === 0) return;
      const { data: urls } = await supabase.storage.from('order-photos').createSignedUrls(fresh.map(r => r.path), 3600);
      if (!alive) return;
      const next = { ...ref.current };
      fresh.forEach((r, i) => { const url = urls?.[i]?.signedUrl; if (url) next[r.slot] = { takenAt: r.taken_at, url }; });
      ref.current = next;
      setShown(next);
    })();
    return () => { alive = false; };
  }, [orderId, phase, tick]);

  return Object.fromEntries(Object.entries(shown).map(([slot, v]) => [slot, v.url]));
}
