import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color } from '@/ui/kit';

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets(); // 휴대폰 아래쪽 버튼(뒤로·홈) 높이. 더하지 않으면 메뉴 글자가 버튼에 가려진다
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: color.text,
      tabBarInactiveTintColor: color.sub,
      tabBarLabelStyle: { fontFamily: 'System', marginTop: 12, fontSize: 17, fontWeight: '900', letterSpacing: -0.5 },
      tabBarStyle: { height: 56 + bottom, paddingBottom: bottom, backgroundColor: '#fff', borderTopWidth: 2, borderTopColor: color.text },
      // 아이콘 대신 노란 띠: 색만이 아니라 모양으로도 지금 탭을 알린다
      tabBarIcon: ({ focused }) => <View style={{ width: '100%', height: 6, backgroundColor: focused ? color.primary : 'transparent' }} />,
      tabBarIconStyle: { position: 'absolute', top: 0, left: 0, right: 0, width: '100%', height: 6 },
    }}>
      <Tabs.Screen name="index" options={{ title: '내 오더' }} />
      <Tabs.Screen name="new" options={{ title: '오더 접수' }} />
      <Tabs.Screen name="account" options={{ title: '내 정보' }} />
    </Tabs>
  );
}
