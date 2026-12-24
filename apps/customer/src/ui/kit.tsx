import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

/** 기사 앱과 같은 '큰 글씨': 검정 + 노랑, 아주 큰 글자와 버튼. 노랑(primary)은 바탕에만 쓰고 글자는 onPrimary로 (흰 바탕 노란 글자는 안 읽힘) */
export const color = {
  bg: '#F1F2F3',
  card: '#FFFFFF',
  text: '#111315',
  sub: '#4C5157',
  line: '#C9CDD2',
  primary: '#FFD60A',
  onPrimary: '#111315',
  danger: '#C21F12',
  dangerBg: '#FBE3E0',
  ok: '#146C34',
  okBg: '#E2F3E7',
  warn: '#7A4800',
  warnBg: '#FFF4CC',
};

export function Screen({ children, scroll = true }: { children: ReactNode; scroll?: boolean }) {
  return (
    <SafeAreaView style={s.screen} edges={['top', 'left', 'right']}>
      {/* 아래쪽은 휴대폰 버튼(뒤로·홈)에 가리지 않게. 탭 화면은 탭이 이미 비켜 있어 0이 된다 */}
      <SafeAreaView style={s.page} edges={['bottom']}>
        {scroll ? <ScrollView contentContainerStyle={s.pad} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          : <View style={[s.pad, { flex: 1 }]}>{children}</View>}
      </SafeAreaView>
    </SafeAreaView>
  );
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={s.title}>{children}</Text>;
}

export function Body({ children, sub, style }: { children: ReactNode; sub?: boolean; style?: object }) {
  return <Text style={[s.body, sub && { color: color.sub }, style]}>{children}</Text>;
}

export function BigButton({ label, onPress, disabled, busy, tone = 'primary', hint }: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean;
  tone?: 'primary' | 'danger' | 'plain'; hint?: string | null;
}) {
  const bg = tone === 'primary' ? color.primary : tone === 'danger' ? color.danger : color.card;
  const fg = tone === 'danger' ? '#fff' : color.onPrimary;
  const off = disabled || busy;
  return (
    <View style={{ gap: 4 }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!off }}
        onPress={off ? undefined : onPress}
        style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: off ? 0.45 : pressed ? 0.8 : 1 },
          tone === 'plain' && { borderWidth: 2, borderColor: color.text }]}>
        {busy ? <ActivityIndicator color={fg} /> : <Text style={[s.btnText, { color: fg }]}>{label}</Text>}
      </Pressable>
      {hint ? <Text style={s.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Field({ label, ...rest }: { label: string } & TextInputProps) {
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput accessibilityLabel={label} placeholderTextColor={color.sub} style={s.input} {...rest} />
    </View>
  );
}

export function Notice({ children, tone = 'warn' }: { children: ReactNode; tone?: 'warn' | 'danger' | 'ok' }) {
  const fg = tone === 'danger' ? color.danger : tone === 'ok' ? color.ok : color.warn;
  const bg = tone === 'danger' ? color.dangerBg : tone === 'ok' ? color.okBg : color.warnBg;
  return <Text style={[s.notice, { color: fg, backgroundColor: bg }]}>{children}</Text>;
}

export function Card({ children }: { children: ReactNode }) {
  return <View style={s.card}>{children}</View>;
}

/** 여럿 중 고르기 */
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }} onPress={onPress} style={[s.chip, on && s.chipOn]}>
      <Text style={[s.chipText, on && { fontWeight: '900' }]}>{label}</Text>
    </Pressable>
  );
}

/** 카드 안 작은 제목 */
export function Heading({ children }: { children: ReactNode }) {
  return <Text style={s.heading}>{children}</Text>;
}

/** 차량번호를 영업용 번호판(노랑 바탕, 검은 글자)처럼 보여 준다 */
export function Plate({ number }: { number: string | null | undefined }) {
  if (!number) return <Text style={[s.body, { color: color.sub }]}>차량번호 없음</Text>;
  return <Text style={s.plate} accessibilityLabel={`차량번호 ${number}`}>{number}</Text>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.text }, // 상태 표시줄 자리는 검정 (글자는 _layout에서 흰색)
  page: { flex: 1, backgroundColor: color.bg },
  pad: { padding: 16, gap: 14 },
  title: { fontSize: 30, fontWeight: '900', color: color.text, letterSpacing: -0.8 },
  body: { fontSize: 18, color: color.text, lineHeight: 26 },
  btn: { minHeight: 62, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
  btnText: { fontSize: 21, fontWeight: '900', textAlign: 'center' },
  hint: { fontSize: 17, color: color.warn, textAlign: 'center' },
  label: { fontSize: 18, fontWeight: '700', color: color.text },
  input: { minHeight: 58, borderWidth: 2, borderColor: color.text, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12, fontSize: 20, backgroundColor: '#fff', color: color.text },
  notice: { fontSize: 18, lineHeight: 25, fontWeight: '700', borderRadius: 10, padding: 14, overflow: 'hidden' },
  card: { backgroundColor: color.card, borderRadius: 10, padding: 16, gap: 8, borderWidth: 1, borderColor: color.line },
  heading: { fontSize: 21, fontWeight: '900', color: color.text, letterSpacing: -0.4 },
  chip: { flex: 1, minHeight: 54, borderRadius: 10, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6, borderWidth: 2, borderColor: color.line, backgroundColor: '#fff' },
  chipOn: { borderColor: color.text, backgroundColor: color.primary },
  chipText: { fontSize: 18, fontWeight: '700', color: color.text, textAlign: 'center' },
  plate: { alignSelf: 'flex-start', backgroundColor: color.primary, color: color.text, borderWidth: 2, borderColor: color.text, borderRadius: 5,
    paddingHorizontal: 12, paddingVertical: 3, fontSize: 22, fontWeight: '900', letterSpacing: 0.5, overflow: 'hidden' },
});
