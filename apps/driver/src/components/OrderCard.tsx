import { KIND_LABEL, kindLabel } from '@takson/shared';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { cardView, type OpenOrder } from '@/lib/orders/list';
import { color } from '@/ui/kit';
import { Text } from '@/ui/text';

/** 카드: 예약, ★팩스★, 탁송·대리 순서로 붙인 뒤 출발 · 거리 / → 도착 · 캐피탈·결제 / 예약 시간·미션. 맨 아래 요금이 적힌 수락 버튼 */
export function OrderCard({ order, onGrab, busy }: { order: OpenOrder; onGrab: () => void; busy: boolean }) {
  const v = cardView(order);
  const rest = [v.badge, order.mission_names.length ? `미션 ${order.mission_names.length}` : null]
    .filter(Boolean).join(' · ');
  return (
    <View style={s.card}>
      {/* 이름이 길면 자르지 않고 다음 줄로: 출발·도착이 안 보이면 수락할 수 없다 */}
      <View style={s.row}>
        {/* 표시가 여럿이라 자리가 모자라면 동네 이름이 통째로 다음 줄로 간다 */}
        <View style={s.from}>
          {order.reserved_at && <Text style={[s.tag, TAG.reserved]}>예약</Text>}
          {order.kind === 'docs' && <Text style={[s.tag, TAG.docs]}>★팩스★</Text>}
          <Text style={[s.tag, TAG[v.drive]]}>{KIND_LABEL[v.drive]}</Text>
          <Text style={[s.route, { flex: undefined, flexShrink: 1 }]}>{order.pickup_area || '출발지'}</Text>
        </View>
        {/* 거리를 모르면 칸을 숨긴다 (위쪽 안내가 위치를 켜라고 알려 줌) */}
        {order.distance_km !== null && <Text style={s.side}>{v.distance}</Text>}
      </View>
      <View style={s.row}>
        <Text style={s.route}>→ {order.dropoff_area || '도착지'}</Text>
        <Text style={s.side}>
          {v.docs ? `${v.docs} ` : ''}<Text style={v.pay === '후불' && { color: color.danger }}>{v.pay}</Text>
        </Text>
      </View>
      {rest ? <Text style={s.rest}>{rest}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel={`${order.reserved_at ? '예약 ' : ''}${kindLabel(order.kind, order.docs_daeri)} ${v.title} ${v.fare} 오더 수락`} onPress={onGrab} disabled={busy}
        style={({ pressed }) => [s.grab, pressed && { opacity: 0.7 }]}>
        <Text style={s.fare}>{v.fare}</Text>
        {busy ? <ActivityIndicator color={color.onPrimary} /> : <Text style={s.grabText}>수락</Text>}
      </Pressable>
    </View>
  );
}

const TAG = {
  reserved: { color: '#fff', backgroundColor: '#C4006E', borderColor: '#C4006E' },
  takson: { color: '#fff', backgroundColor: color.ok, borderColor: color.ok },
  daeri: { color: '#fff', backgroundColor: '#1557D6', borderColor: '#1557D6' },
  docs: { color: color.primary, backgroundColor: color.text },
};

const s = StyleSheet.create({
  card: { backgroundColor: color.card, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 16, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  from: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 6 },
  tag: { flexShrink: 0, fontSize: 17, fontWeight: '900', borderWidth: 2, borderColor: color.text, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 7, overflow: 'hidden' },
  route: { flex: 1, fontSize: 25, lineHeight: 33, fontWeight: '900', letterSpacing: -0.8, color: color.text },
  side: { flexShrink: 0, maxWidth: '52%', textAlign: 'right', fontSize: 18, fontWeight: '700', color: color.text },
  rest: { fontSize: 18, fontWeight: '700', color: color.warn, marginTop: 2 },
  grab: { minHeight: 62, marginTop: 8, borderRadius: 10, backgroundColor: color.primary, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18 },
  fare: { fontSize: 26, fontWeight: '900', letterSpacing: -0.5, color: color.onPrimary },
  grabText: { fontSize: 22, fontWeight: '900', color: color.onPrimary },
});
