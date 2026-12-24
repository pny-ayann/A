import { router, type Href } from 'expo-router';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { usePhotoQueue } from '@/lib/photos/PhotoQueueProvider';
import { lostReasons, type Slot } from '@/lib/photos/queue';
import { photoSlotState } from '@/lib/photos/slotState';
import { photoTodo } from '@/lib/photos/steps';
import { useUploadedPhotos } from '@/lib/photos/useUploadedPhotos';
import { BigButton, color } from '@/ui/kit';
import { Text } from '@/ui/text';

export const SLOTS: Slot[] = ['front', 'back', 'left', 'right', 'dashboard', 'key'];
export const SLOT_LABEL: Record<Slot, string> = { front: '앞', back: '뒤', left: '왼쪽', right: '오른쪽', dashboard: '계기판', key: '차키' };

/**
 * 출발·도착 필수 사진 6칸. 서버에 있음(✓) / 휴대폰에서 올리는 중(대기) / 없음(눌러서 찍기).
 * missing = 서버 missing_photos 결과
 */
export function PhotoSlots({ orderId, phase, missing, rejected = {}, aiFlagged = {} }: {
  orderId: string; phase: 'pickup' | 'dropoff'; missing: string[];
  /** 관제가 불인정한 칸 → 이유 */
  rejected?: Record<string, string>;
  /** 휴대폰 AI가 경고한 칸(관제가 안 푼 것) → 이유 */
  aiFlagged?: Record<string, string>;
}) {
  const { items, lost, uploadedTick } = usePhotoQueue();
  const uploaded = useUploadedPhotos(orderId, phase, uploadedTick);
  const inQueue = (s: Slot) => items.find(i => i.orderId === orderId && i.phase === phase && i.slot === s);
  const queued = (s: Slot) => !!inQueue(s);
  // 휴대폰에서 파일을 잃은 칸도 빨간 칸(다시 찍기)으로
  const bad = { ...lostReasons(lost, orderId, phase, missing), ...rejected };
  const state = (s: Slot) => photoSlotState(s, missing, queued(s), bad);
  const todo = photoTodo(SLOTS, missing, s => queued(s as Slot), bad) as Slot[];
  const pendingAll = items.filter(i => i.orderId === orderId).length;

  const shoot = (slots: Slot[]) =>
    router.push(`/order/${orderId}/camera?phase=${phase}&slots=${slots.join(',')}` as Href);

  return (
    <View style={{ gap: 10 }}>
      <Text style={s.head}>{phase === 'pickup' ? '출발 사진' : '도착 사진'} (6장 필수)</Text>
      {pendingAll > 0 && <Text style={s.pending}>업로드 대기 {pendingAll}장 · 신호가 잡히면 저절로 올라가요</Text>}
      <View style={s.grid}>
        {SLOTS.map(slot => {
          const st = state(slot);
          const photo = inQueue(slot)?.localUri ?? uploaded[slot]; // 올리는 중이면 휴대폰 사진, 아니면 올린 사진
          return (
            <Pressable key={slot} accessibilityRole="button" accessibilityLabel={`${SLOT_LABEL[slot]} 사진`}
              onPress={() => shoot([slot])}
              style={[s.cell, st.key === 'done' && s.done, st.key === 'queued' && s.queued, st.key === 'rejected' && s.bad]}>
              {photo && <Image source={{ uri: photo }} resizeMode="cover" style={s.photo} accessibilityLabel={`찍은 ${SLOT_LABEL[slot]} 사진`} />}
              <Text style={s.cellLabel}>{SLOT_LABEL[slot]}</Text>
              <Text style={[s.cellState, st.key === 'rejected' && s.badText]} numberOfLines={3}>{st.text}</Text>
            </Pressable>
          );
        })}
      </View>
      {Object.keys(aiFlagged).some(k => bad[k] && !queued(k as Slot)) && <Text style={s.aiHelp}>계속 안 되면 관제에 연락해 주세요</Text>}
      {todo.length > 0 && <BigButton label={`빈 칸 ${todo.length}장 이어서 찍기`} onPress={() => shoot(todo)} />}
      <BigButton label="추가 사진 (흠집 등)" tone="plain"
        onPress={() => router.push(`/order/${orderId}/camera?phase=extra&slots=extra` as Href)} />
    </View>
  );
}

const s = StyleSheet.create({
  head: { fontSize: 22, fontWeight: '900', color: color.text },
  pending: { fontSize: 18, fontWeight: '700', color: color.warn, backgroundColor: color.warnBg, padding: 10, borderRadius: 8 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '31%', minHeight: 72, borderRadius: 10, borderWidth: 2, borderColor: color.line, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', overflow: 'hidden' },
  photo: { width: '100%', height: 84 },
  done: { borderColor: color.ok, borderStyle: 'solid', backgroundColor: color.okBg },
  queued: { borderColor: color.warn, borderStyle: 'solid', backgroundColor: color.warnBg },
  bad: { borderColor: color.danger, borderStyle: 'solid', backgroundColor: color.dangerBg },
  aiHelp: { fontSize: 18, fontWeight: '700', color: color.danger },
  badText: { color: color.danger, fontWeight: '700', textAlign: 'center' },
  cellLabel: { fontSize: 20, fontWeight: '700', color: color.text },
  cellState: { fontSize: 16, color: color.sub },
});
