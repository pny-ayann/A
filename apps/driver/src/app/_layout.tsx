import * as Sentry from '@sentry/react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/lib/auth/AuthProvider';
import { LocationReporter } from '@/lib/location/LocationReporter';
import '@/lib/location/task'; // 화면 꺼짐 위치 작업 등록 (앱 시작 때 꼭 한 번)
import { PushSetup } from '@/lib/push/PushSetup';
import { PhotoQueueProvider } from '@/lib/photos/PhotoQueueProvider';
import { color } from '@/ui/kit';
import { TextSizeProvider, useTextScale } from '@/ui/text';

function Gate() {
  const { ready, route } = useAuth();
  const scale = useTextScale();
  if (!ready) {
    return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: color.bg }}><ActivityIndicator size="large" /></View>;
  }
  return (
    <Stack screenOptions={{ headerShown: false, headerStyle: { backgroundColor: color.text }, headerTintColor: '#fff', headerTitleStyle: { fontSize: 22 * scale, fontWeight: '900' } }}>
      <Stack.Protected guard={route === 'login'}>
        <Stack.Screen name="login" />
        <Stack.Screen name="signup" />
      </Stack.Protected>
      <Stack.Protected guard={route === 'pending' || route === 'suspended'}>
        <Stack.Screen name="pending" />
      </Stack.Protected>
      <Stack.Protected guard={route === 'home'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="order/[id]/index" options={{ headerShown: true, title: '오더' }} />
        <Stack.Screen name="order/[id]/camera" options={{ presentation: 'fullScreenModal' }} />
        <Stack.Screen name="order/[id]/chat" options={{ headerShown: true, title: '관제 문의' }} />
        <Stack.Screen name="order/[id]/fuel" options={{ headerShown: true, title: '주유 등록' }} />
        <Stack.Screen name="wallet/withdraw" options={{ headerShown: true, title: '출금 신청' }} />
        <Stack.Screen name="wallet/account" options={{ headerShown: true, title: '받을 계좌' }} />
        <Stack.Screen name="text-size" options={{ headerShown: true, title: '글씨 크기' }} />
        <Stack.Screen name="examples/[companyId]" options={{ headerShown: true, title: '작성방법 예시' }} />
      </Stack.Protected>
    </Stack>
  );
}

// 앱 오류를 Sentry로 보낸다. 주소(EXPO_PUBLIC_SENTRY_DSN)가 없으면 꺼진 채로 둔다
const dsn = process.env.EXPO_PUBLIC_SENTRY_DSN;
Sentry.init({ dsn, enabled: !!dsn, environment: __DEV__ ? 'development' : 'production' });

export default Sentry.wrap(RootLayout);

function RootLayout() {
  return (
    <SafeAreaProvider>
      <TextSizeProvider><AuthProvider>
        <StatusBar style="light" />
        <PhotoQueueProvider>
          <LocationReporter>
            <Gate />
            <PushSetup />
          </LocationReporter>
        </PhotoQueueProvider>
      </AuthProvider></TextSizeProvider>
    </SafeAreaProvider>
  );
}
