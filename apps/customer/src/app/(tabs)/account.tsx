import { useAuth } from '@/lib/auth/AuthProvider';
import { BigButton, Body, Card, Heading, Screen, Title } from '@/ui/kit';

/** 내 정보: 업체 이름, 내 이름, 로그아웃 */
export default function Account() {
  const { profile, companyName, signOut } = useAuth();
  return (
    <Screen>
      <Title>내 정보</Title>
      <Card>
        <Body sub>업체</Body>
        <Heading>{companyName ?? '-'}</Heading>
        <Body sub>이름</Body>
        <Heading>{profile?.name ?? '-'}</Heading>
      </Card>
      <BigButton label="로그아웃" tone="plain" onPress={() => void signOut()} />
    </Screen>
  );
}
