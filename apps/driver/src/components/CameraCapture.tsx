import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRef, useState } from 'react';
import { GestureResponderEvent, Linking, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BigButton, Body, color } from '@/ui/kit';
import { pinchZoom, ZOOM_STEPS } from '@/lib/photos/zoom';
import { Text } from '@/ui/text';

/**
 * 앱 안 카메라로 찍는 전체 화면 촬영기. onGallery를 주면 갤러리에서 고르는 버튼도 보인다 (갤러리 사진은 관제에 표시됨).
 * onShot에는 찍은 원본(임시 파일)의 주소와 크기가 온다.
 */
/** frame: 화면에 맞춤 테두리 (차량 = 가로 넓게, 서류 = A4 세로). wide = 휴대폰을 옆으로 눕혔을 때 */
const FRAME = {
  car: { box: { width: '92%', aspectRatio: 1.6 }, wide: { height: '85%', aspectRatio: 1 / 1.6 }, hint: '차 전체가 테두리 안에 들어오게 찍어 주세요' },
  doc: { box: { width: '80%', aspectRatio: 0.707 }, wide: { height: '80%', aspectRatio: 1 / 0.707 }, hint: '서류 네 모서리가 테두리 안에 들어오게 찍어 주세요' },
} as const;

function touchDist(e: GestureResponderEvent) {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
}

export function CameraCapture({ label, onShot, onCancel, frame, onGallery, onScan, onPhoneCamera }: {
  label: string;
  onShot: (uri: string, size: { width: number; height: number }) => void | Promise<void>;
  onCancel: () => void;
  frame?: 'car' | 'doc';
  /** 휴대폰 갤러리에서 고르기 (없으면 버튼 숨김) */
  onGallery?: () => void;
  /** 구글 문서 스캐너로 찍기 (없으면 버튼 숨김) */
  onScan?: () => void;
  /** 휴대폰 기본 카메라로 찍기 — 0.5배(넓게)는 거기서만 된다 (없으면 버튼 숨김) */
  onPhoneCamera?: () => void;
}) {
  const [permission, requestPermission] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [zoom, setZoom] = useState(1);
  // 앱 화면은 세로 고정이라 테두리·글자만 돌려 준다. 사진 방향은 카메라가 휴대폰 기울기를 보고 맞춘다.
  const [wide, setWide] = useState(false);
  const pinch = useRef<{ zoom: number; dist: number } | null>(null);

  if (!permission) return <View style={s.full} />;
  if (!permission.granted) {
    return (
      <SafeAreaView style={[s.full, s.pad]}>
        <Body>사진을 찍으려면 카메라를 허용해 주세요.</Body>
        {permission.canAskAgain
          ? <BigButton label="카메라 허용" onPress={requestPermission} />
          : <BigButton label="설정 열기" onPress={() => void Linking.openSettings()} />}
        {onGallery && <BigButton label="갤러리에서 고르기" tone="plain" onPress={onGallery} />}
        <BigButton label="취소" tone="plain" onPress={onCancel} />
      </SafeAreaView>
    );
  }

  async function shoot() {
    if (!cam.current || busy) return;
    setBusy(true);
    try {
      const p = await cam.current.takePictureAsync({ quality: 0.9, shutterSound: false });
      if (p) await onShot(p.uri, { width: p.width, height: p.height });
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={s.full}>
      <CameraView ref={cam} style={StyleSheet.absoluteFill} facing="back" ratio="4:3" zoom={zoom} onCameraReady={() => setReady(true)} />
      {/* 두 손가락으로 벌리면 확대, 오므리면 축소 */}
      <View
        style={StyleSheet.absoluteFill}
        onTouchMove={(e) => {
          const d = touchDist(e);
          if (!d) { pinch.current = null; return; }
          if (!pinch.current) pinch.current = { zoom, dist: d };
          else setZoom(pinchZoom(pinch.current.zoom, pinch.current.dist, d));
        }}
        onTouchEnd={() => { pinch.current = null; }}
      />
      {frame && (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.center]}>
          <View style={[s.frame, wide ? FRAME[frame].wide : FRAME[frame].box]} />
        </View>
      )}
      <SafeAreaView style={s.overlay} edges={['top', 'bottom']} pointerEvents="box-none">
        <View pointerEvents="none" style={[{ gap: 8, alignItems: 'center' }, wide && s.turned]}>
          <Text style={s.label}>{label}</Text>
          {frame && <Text style={s.hint}>{wide ? '휴대폰을 옆으로 눕혀서 찍어 주세요' : FRAME[frame].hint}</Text>}
        </View>
        <View style={{ gap: 10 }}>
          {!ZOOM_STEPS.some((z) => Math.abs(zoom - z) < 0.05) && <Text style={[s.chipText, { textAlign: 'center' }]}>{zoom.toFixed(1)}배</Text>}
          <View style={s.row}>
            {ZOOM_STEPS.map((z) => (
              <Pressable key={z} accessibilityLabel={`${z}배`} style={[s.chip, Math.abs(zoom - z) < 0.05 && s.chipOn]} onPress={() => setZoom(z)}>
                <Text style={s.chipText}>{z}배</Text>
              </Pressable>
            ))}
            <Pressable style={[s.chip, { paddingHorizontal: 14 }]} onPress={() => setWide((w) => !w)}>
              <Text style={s.chipText}>{wide ? '세로로 찍기' : '가로로 찍기'}</Text>
            </Pressable>
          </View>
          {onScan && <BigButton label="스캔하기 (반듯하게 펴 줘요)" onPress={onScan} disabled={busy} />}
          <BigButton label="찍기" tone={onScan ? 'plain' : undefined} onPress={shoot} disabled={!ready} busy={busy} />
          {onPhoneCamera && <BigButton label="휴대폰 카메라로 찍기" tone="plain" onPress={onPhoneCamera} disabled={busy} />}
          {onGallery && <BigButton label="갤러리에서 고르기" tone="plain" onPress={onGallery} disabled={busy} />}
          <BigButton label="취소" tone="plain" onPress={onCancel} />
        </View>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#000' },
  pad: { padding: 16, gap: 14, backgroundColor: color.bg },
  overlay: { flex: 1, justifyContent: 'space-between', padding: 16 },
  center: { alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 8 },
  chip: { minWidth: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.6)', borderWidth: 1.5, borderColor: '#fff' },
  chipOn: { backgroundColor: '#FFD400', borderColor: '#FFD400' },
  chipText: { color: '#fff', fontSize: 18, fontWeight: '700', textShadowColor: '#000', textShadowRadius: 4 },
  turned: { marginTop: 140, transform: [{ rotate: '90deg' }] },
  frame: { borderWidth: 3, borderColor: '#FFD400', borderRadius: 12 },
  hint: { color: '#fff', fontSize: 17, fontWeight: '700', textAlign: 'center', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
  label: { alignSelf: 'center', color: '#fff', fontSize: 22, fontWeight: '700', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 10 },
});
