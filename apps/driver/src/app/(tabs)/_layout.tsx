import { Tabs } from 'expo-router/js-tabs';
import { useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '@/ui/kit';
import { useTextScale } from '@/ui/text';

export default function TabsLayout() {
  const scale = useTextScale();
  const { width } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets(); // 휴대폰 아래쪽 버튼(뒤로·홈) 높이. 더하지 않으면 메뉴 글자가 버튼에 가려진다
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: color.text,
      tabBarInactiveTintColor: color.sub,
      // 탭이 여럿이라 아주 좁은 휴대폰(360 미만)에서는 글자를 조금 줄여 안 잘리게
      tabBarLabelStyle: { fontFamily: 'System', marginTop: 12, fontSize: (width < 360 ? 14 : 17) * scale, fontWeight: '900', letterSpacing: width < 360 ? -1 : -0.5 },
      tabBarStyle: { height: 56 + bottom, paddingBottom: bottom, backgroundColor: '#fff', borderTopWidth: 2, borderTopColor: color.text },
      // 아이콘 대신 노란 띠: 색만이 아니라 모양으로도 지금 탭을 알린다
      tabBarIcon: ({ focused }) => <View style={{ width: '100%', height: 6, backgroundColor: focused ? color.primary : 'transparent' }} />,
      tabBarIconStyle: { position: 'absolute', top: 0, left: 0, right: 0, width: '100%', height: 6 },
    }}>
      <Tabs.Screen name="index" options={{ title: '주문 목록' }} />
      <Tabs.Screen name="current" options={{ title: '진행 중' }} />
      <Tabs.Screen name="history" options={{ title: '운행 내역' }} />
      <Tabs.Screen name="wallet" options={{ title: '충전금' }} />
    </Tabs>
  );
}
