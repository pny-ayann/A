import { errorMessage, kindLabel } from '@takson/shared';
import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Linking, Platform, View } from 'react-native';
import { actionsFor } from '@/lib/orders/actions';
import { ago, statusLabel } from '@/lib/orders/labels';
import { useOrder, type Stop } from '@/lib/orders/useOrder';
import { supabase } from '@/lib/supabase';
import { kstShort, won } from '@/lib/time';
import { useFocusedInterval } from '@/lib/useInterval';
import { BigButton, Body, Card, color, Heading, Notice, Plate, Screen, Title } from '@/ui/kit';

const STEPS = ['open', 'assigned', 'arrived_pickup', 'driving', 'completed'] as const;
const RUNNING = ['assigned', 'arrived_pickup', 'driving'];

function StopBlock({ title, stop }: { title: string; stop: Stop }) {
  return (
    <View style={{ gap: 4, paddingVertical: 6 }}>
      <Body sub style={{ fontWeight: '700' }}>{title}</Body>
      <Body style={{ fontSize: 23, lineHeight: 31, fontWeight: '900' }}>{stop.address}{stop.detail ? `\n${stop.detail}` : ''}</Body>
      {!!(stop.contact_name || stop.contact_phone) && (
        <Body sub>{[stop.contact_name, stop.contact_phone].filter(Boolean).join(' · ')}</Body>
      )}
    </View>
  );
}

/** 오더 상세: 상태, 경로, 차량, 요금, 기사(전화·위치), 기록 */
export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { order, events, driver, missing, reload } = useOrder(id);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [loc, setLoc] = useState<{ lat: number; lng: number; updated_at: string } | null>(null);
  const [now, setNow] = useState(new Date());

  const running = !!order && RUNNING.includes(order.status);
  const readLocation = useCallback(async () => {
    setNow(new Date());
    if (!order?.driver_id || !RUNNING.includes(order.status)) { setLoc(null); return; }
    const { data } = await supabase.from('driver_locations').select('lat, lng, updated_at').eq('driver_id', order.driver_id).maybeSingle();
    setLoc((data as typeof loc) ?? null);
  }, [order?.driver_id, order?.status]);
  useFocusedInterval(() => void readLocation(), 30_000);
  // 기사·상태가 바뀌면 바로 한 번
  useEffect(() => { void readLocation(); }, [readLocation]);

  if (missing) return <Screen><Notice tone="danger">오더를 찾을 수 없어요.</Notice></Screen>;
  if (!order) return <Screen><Body sub>불러오는 중…</Body></Screen>;

  const acts = actionsFor(order.status);

  async function cancel() {
    setActionError(null);
    setBusy(true);
    const { error } = await supabase.rpc('customer_cancel_order', { p_order_id: id });
    setBusy(false);
    if (error) setActionError(errorMessage(error.message));
    void reload();
  }
  function askCancel() {
    const msg = '이 오더를 취소할까요? 되돌릴 수 없어요.';
    if (Platform.OS === 'web') { if (window.confirm(msg)) void cancel(); return; }
    Alert.alert('오더 취소', msg, [{ text: '아니요', style: 'cancel' }, { text: '취소할게요', style: 'destructive', onPress: () => void cancel() }]);
  }

  const stepIdx = STEPS.indexOf(order.status as (typeof STEPS)[number]);
  const statusEvents = events.filter(e => e.type === 'status' && e.to_status);

  return (
    <Screen>
      <View style={{ gap: 4 }}>
        <Title>{statusLabel(order.status)}</Title>
        <Body sub>오더 번호 {order.order_no}</Body>
        {!!order.reserved_at && <Body style={{ color: color.warn, fontSize: 21, lineHeight: 29, fontWeight: '900' }}>예약 {kstShort(order.reserved_at)}</Body>}
      </View>

      {order.status !== 'cancelled' && (
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {STEPS.map((s, i) => (
            <View key={s} style={{ flex: 1, height: 12, borderRadius: 4, borderWidth: 1.5, borderColor: i <= stepIdx ? color.text : color.line, backgroundColor: i <= stepIdx ? color.primary : '#fff' }} />
          ))}
        </View>
      )}

      {!!order.driver_id && (
        <Card>
          <Heading>기사</Heading>
          <Body>{driver?.name ?? '기사'}{driver?.phone ? ` · ${driver.phone}` : ''}</Body>
          {!!driver?.phone && order.status !== 'completed' && (
            <BigButton label="기사에게 전화" tone="plain" onPress={() => void Linking.openURL(`tel:${driver.phone}`)} />
          )}
          {running && (loc
            ? <BigButton label={`기사 위치 보기 (${ago(loc.updated_at, now)})`} tone="plain"
                onPress={() => void Linking.openURL(`https://map.kakao.com/link/map/${encodeURIComponent('기사 위치')},${loc.lat},${loc.lng}`)} />
            : <Body sub>기사 위치를 아직 받지 못했어요.</Body>)}
        </Card>
      )}

      <Card>
        <StopBlock title="출발지" stop={order.pickup} />
        {order.waypoints.map((w, i) => <StopBlock key={i} title={`경유지 ${i + 1}`} stop={w} />)}
        <StopBlock title="도착지" stop={order.dropoff} />
      </Card>

      <Card>
        <Body>{kindLabel(order.kind, order.docs_daeri)}{order.capital_name ? ` · ${order.capital_name}` : ''}{order.seal_count ? ` · 인감 ${order.seal_count}장` : ''}</Body>
        <Plate number={order.vehicle_number} />
        {!!(order.vehicle_model || order.vehicle_color || order.transmission) && (
          <Body sub>{[order.vehicle_model, order.vehicle_color, order.transmission === 'auto' ? '오토' : order.transmission === 'manual' ? '수동' : null].filter(Boolean).join(' · ')}</Body>
        )}
        <Body style={{ fontSize: 23, lineHeight: 31, fontWeight: '900' }}>{won(order.fare)} · {order.payment_method === 'cash' ? '현금' : '후불'}{order.distance_km ? ` · ${order.distance_km}km` : ''}</Body>
        {order.missions.length > 0 && <Body sub>미션: {order.missions.map(m => m.name).join(', ')}</Body>}
        {!!order.driver_memo && <Body sub>기사 메모: {order.driver_memo}</Body>}
      </Card>

      {order.status !== 'open' && order.status !== 'cancelled' && (
        <BigButton label="사진·주유비 보기" tone="plain" onPress={() => router.push(`/order/${id}/photos` as Href)} />
      )}
      {acts.edit && <BigButton label="수정" tone="plain" onPress={() => router.push(`/order/${id}/edit` as Href)} />}
      {acts.amend && <BigButton label="변경 요청 (도착지·경유지·미션)" tone="plain" onPress={() => router.push(`/order/${id}/amend` as Href)} />}
      {acts.cancel && <BigButton label="오더 취소" tone="danger" busy={busy} onPress={askCancel} />}
      {!!actionError && <Notice tone="danger">{actionError}</Notice>}

      <Card>
        <Heading>기록</Heading>
        <Body sub>{kstShort(order.created_at)} 접수</Body>
        {statusEvents.map(e => (
          <Body key={e.id} sub>{kstShort(e.created_at)} {statusLabel(e.to_status as never)}{e.reason ? ` – ${e.reason}` : ''}</Body>
        ))}
      </Card>
    </Screen>
  );
}
