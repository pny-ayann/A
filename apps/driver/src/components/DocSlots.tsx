import { errorMessage } from '@takson/shared';
import { router, type Href } from 'expo-router';
import { useState } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import type { DocInfo } from '@/lib/orders/useOrder';
import { shareForms } from '@/lib/orders/shareForms';
import { usePhotoQueue } from '@/lib/photos/PhotoQueueProvider';
import { lostReasons } from '@/lib/photos/queue';
import { photoTodo, stepsParam, type Step } from '@/lib/photos/steps';
import { useUploadedPhotos } from '@/lib/photos/useUploadedPhotos';
import { SLOTS } from './PhotoSlots';
import { supabase } from '@/lib/supabase';
import { BigButton, color, Notice } from '@/ui/kit';
import { Text, TextInput } from '@/ui/text';

/** 칸 이름 (slot: 'registration' | 'seal' | 캐피탈 예시 id) */
export function docLabel(slot: string, examples: { id: string; title: string }[]): string {
  if (slot === 'registration') return '자동차등록증';
  if (slot === 'seal') return '인감(본인서명사실확인서)';
  return examples.find(e => e.id === slot)?.title ?? '캐피탈 서류';
}

/**
 * 서류탁송 서류 사진 카드: 칸마다 찍기 / 관제 확인 중 / ✓ 인정 / ✗ 불인정(이유), 인감 수량, 작성 예시 보기.
 * 칸 목록은 서버(required_doc_slots)와 같게: 등록증, 인감, 표지가 아닌 캐피탈 예시 순서.
 */
export function DocSlots({ orderId, companyId, docs, sealCount, capitalId, reload, pickupMissing = [], pickupRejected = {} }: {
  orderId: string; companyId: string; docs: DocInfo; sealCount: number | null; capitalId: string | null; reload: () => Promise<void>;
  /** 출발 사진 빈 칸·불인정 칸: 서류를 다 찍고 이어서 찍는다 */
  pickupMissing?: string[]; pickupRejected?: Record<string, string>;
}) {
  const { items, lost, uploadedTick } = usePhotoQueue();
  const uploaded = useUploadedPhotos(orderId, 'docs', uploadedTick);
  const lostDocs = lostReasons(lost, orderId, 'docs', docs.state.missing);
  const [count, setCount] = useState(sealCount ? String(sealCount) : '');
  const [msg, setMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const slots = ['registration', 'seal', ...docs.examples.filter(e => !e.is_cover).map(e => e.id)];
  const queued = (s: string) => items.some(i => i.orderId === orderId && i.phase === 'docs' && i.slot === s);
  const state = (s: string) => {
    if (queued(s)) return { key: 'queued' as const, text: '올리는 중' };
    const r = docs.state.rejected.find(x => x.slot === s);
    if (r) return { key: 'rejected' as const, text: `✗ 불인정 · ${r.reason}` };
    if (lostDocs[s]) return { key: 'rejected' as const, text: '✗ 다시 찍기 · 파일 없음' };
    if (docs.state.missing.includes(s)) return { key: 'empty' as const, text: '찍기' };
    if (docs.state.pending.includes(s)) return { key: 'pending' as const, text: '관제 확인 중' };
    return { key: 'ok' as const, text: '✓ 인정' };
  };
  const shoot = (list: string[], then: string[] = []) => {
    const steps: Step[] = [...list.map(slot => ({ phase: 'docs' as const, slot })), ...then.map(slot => ({ phase: 'pickup' as const, slot }))];
    const names = steps.map(s => (s.phase === 'docs' ? docLabel(s.slot, docs.examples) : ''));
    router.push(`/order/${orderId}/camera?phase=docs&slots=${stepsParam(steps)}&labels=${encodeURIComponent(names.join('|'))}` as Href);
  };
  const todo = slots.filter(s => ['empty', 'rejected'].includes(state(s).key));
  const pickupBad = { ...lostReasons(lost, orderId, 'pickup', pickupMissing), ...pickupRejected };
  const pickupTodo = photoTodo(SLOTS, pickupMissing,
    s => items.some(i => i.orderId === orderId && i.phase === 'pickup' && i.slot === s), pickupBad);

  async function sendForms(capital: string) {
    setSharing(true);
    try {
      if (await shareForms(capital, companyId) === 'none') Alert.alert('빈 양식 없음', '이 회사는 아직 양식이 없어요. 관제에 물어봐 주세요.');
    } catch (e) {
      Alert.alert('양식 보내기 실패', errorMessage(e instanceof Error ? e.message : String(e)));
    } finally {
      setSharing(false);
    }
  }

  async function saveCount() {
    const n = Number(count);
    setMsg(null);
    if (!Number.isInteger(n) || n < 1) { setMsg('인감 수량을 1 이상 숫자로 적어 주세요.'); return; }
    setSaving(true);
    const { error } = await supabase.rpc('set_seal_count', { p_order_id: orderId, p_count: n });
    setSaving(false);
    if (error) { setMsg(errorMessage(error.message)); return; }
    await reload();
  }

  return (
    <View style={{ gap: 10 }}>
      <Text style={s.head}>서류 사진{docs.capitalName ? ` · ${docs.capitalName}` : ''}</Text>
      <Text style={s.sub}>서류 네 모서리가 다 보이게, 반듯하게 찍어 주세요. 관제가 확인해야 출발할 수 있어요.</Text>
      <View style={s.grid}>
        {slots.map(slot => {
          const st = state(slot);
          // 올리는 중이면 휴대폰 사진, 아니면 올린 사진
          const photo = items.find(i => i.orderId === orderId && i.phase === 'docs' && i.slot === slot)?.localUri ?? uploaded[slot];
          return (
            <Pressable key={slot} accessibilityRole="button" accessibilityLabel={`${docLabel(slot, docs.examples)} 사진`}
              onPress={() => shoot([slot])}
              style={[s.cell, st.key === 'ok' && s.ok, (st.key === 'pending' || st.key === 'queued') && s.wait, st.key === 'rejected' && s.bad]}>
              {photo && <Image source={{ uri: photo }} resizeMode="cover" style={s.photo} accessibilityLabel={`찍은 ${docLabel(slot, docs.examples)} 사진`} />}
              <Text style={s.cellLabel} numberOfLines={2}>{docLabel(slot, docs.examples)}</Text>
              <Text style={[s.cellState, st.key === 'rejected' && { color: color.danger, fontWeight: '700' }]} numberOfLines={3}>{st.text}</Text>
            </Pressable>
          );
        })}
      </View>
      {todo.length > 0 && (pickupTodo.length > 0
        ? <BigButton label={`남은 사진 모두 찍기 (서류 ${todo.length}장 + 출발 ${pickupTodo.length}장)`} onPress={() => shoot(todo, pickupTodo)} />
        : <BigButton label={`서류 ${todo.length}장 이어서 찍기`} onPress={() => shoot(todo)} />)}
      <View style={s.row}>
        <Text style={s.label}>인감 수량</Text>
        <TextInput value={count} onChangeText={setCount} keyboardType="number-pad" accessibilityLabel="인감 수량"
          placeholder="0" placeholderTextColor={color.sub} style={s.input} />
        <Text style={s.label}>장</Text>
        <View style={{ flex: 1 }}>
          <BigButton label={sealCount ? '수량 고치기' : '수량 저장'} tone="plain" busy={saving} onPress={() => void saveCount()} />
        </View>
      </View>
      {msg && <Notice tone="danger">{msg}</Notice>}
      {capitalId && <BigButton label="작성방법 예시 보기" tone="plain" onPress={() => router.push(`/examples/${capitalId}?co=${companyId}` as Href)} />}
      {capitalId && <BigButton label="빈 양식 보내기 (팩스·메일·문자)" tone="plain" busy={sharing} onPress={() => void sendForms(capitalId)} />}
    </View>
  );
}

const s = StyleSheet.create({
  head: { fontSize: 22, fontWeight: '900', color: color.text },
  sub: { fontSize: 17, color: color.sub },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { width: '100%', height: 110, borderRadius: 8 },
  cell: { width: '48%', minHeight: 80, padding: 8, borderRadius: 10, borderWidth: 2, borderColor: color.line, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', gap: 4 },
  ok: { borderColor: color.ok, borderStyle: 'solid', backgroundColor: color.okBg },
  wait: { borderColor: color.warn, borderStyle: 'solid', backgroundColor: color.warnBg },
  bad: { borderColor: color.danger, borderStyle: 'solid', backgroundColor: color.dangerBg },
  cellLabel: { fontSize: 18, fontWeight: '700', color: color.text, textAlign: 'center' },
  cellState: { fontSize: 16, color: color.sub, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 18, fontWeight: '700', color: color.text },
  input: { width: 64, minHeight: 62, borderWidth: 2, borderColor: color.text, borderRadius: 10, backgroundColor: '#fff', paddingHorizontal: 10, fontSize: 22, fontWeight: '900', textAlign: 'center', color: color.text },
});
