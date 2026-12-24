import { Pressable, View } from 'react-native';
import { OrderCard } from '@/components/OrderCard';
import { TEXT_SIZES, type TextSize } from '@/lib/textSize';
import { Body, color, Screen } from '@/ui/kit';
import { Text, useTextSize } from '@/ui/text';

const SAMPLE = {
  id: 'sample', order_no: '', kind: 'docs', docs_daeri: false, reserved_at: null, pickup_area: '수원시 권선구', dropoff_area: '용인시 기흥구',
  fare: 30000, payment_method: 'postpaid', distance_km: 0.8, mission_names: [], capital_name: 'KB할부',
} as const;

/** 글씨 크기: 누르면 바로 앱 전체에 적용 */
export default function TextSizeScreen() {
  const { size, setSize } = useTextSize();
  return (
    <Screen>
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        {(Object.keys(TEXT_SIZES) as TextSize[]).map(k => (
          <Pressable key={k} accessibilityRole="radio" accessibilityState={{ checked: size === k }} onPress={() => setSize(k)}
            style={{ minHeight: 62, borderRadius: 10, borderWidth: 2, borderColor: color.text, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center',
              justifyContent: 'space-between', backgroundColor: size === k ? color.primary : color.card }}>
            <Text style={{ fontSize: 21, fontWeight: '900', color: color.text }}>{TEXT_SIZES[k].label}</Text>
            {size === k && <Text style={{ fontSize: 18, fontWeight: '700', color: color.text }}>✓ 지금 크기</Text>}
          </Pressable>
        ))}
      </View>
      <Body sub>아래는 보기예요. 고르면 앱 전체 글씨가 바로 바뀌어요.</Body>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ borderRadius: 10, overflow: 'hidden' }}>
        <OrderCard order={{ ...SAMPLE, mission_names: [] }} busy={false} onGrab={() => {}} />
      </View>
    </Screen>
  );
}
