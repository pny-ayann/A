import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Platform } from 'react-native';
import { CameraCapture } from '@/components/CameraCapture';
import { SLOT_LABEL } from '@/components/PhotoSlots';
import { usePhotoQueue } from '@/lib/photos/PhotoQueueProvider';
import type { Phase, Slot } from '@/lib/photos/queue';
import { checkCar, scanDocument } from '@/lib/photos/ai';
import { AI_CHECK_SLOTS, AI_QUESTION, type AiWarning } from '@/lib/photos/aiRules';
import { galleryRun, parseSteps, type Step } from '@/lib/photos/steps';

/** AI가 찾은 차 사진 문제를 묻는다. true = 다시 찍기 */
const askRetake = (w: AiWarning) => new Promise<boolean>(res => Alert.alert(AI_QUESTION[w],
  '이대로 올리면 빨간 칸으로 남아 다시 찍어야 출발할 수 있어요',
  [{ text: '다시 찍기', onPress: () => res(true) }, { text: '이대로 올리기', onPress: () => res(false) }],
  { cancelable: false }));

/** 차 칸이면 AI로 확인. 다시 찍기면 'retake', 아니면 붙일 경고(없으면 null) */
async function carCheck(step: Step, uri: string, width: number, height: number): Promise<AiWarning | null | 'retake'> {
  if ((step.phase !== 'pickup' && step.phase !== 'dropoff') || !AI_CHECK_SLOTS.includes(step.slot)) return null;
  const w = await checkCar(uri, width, height);
  return w && await askRetake(w) ? 'retake' : w;
}

/**
 * 사진 칸을 차례로 찍는 화면. 다 찍으면 돌아간다. extra는 한 장.
 * slots=front,back,... (phase 단계) 또는 slots=docs:registration,pickup:front,... (서류 다음 출발 사진처럼 이어 찍기).
 * 서류 칸은 labels=칸 이름들('|'로 구분, slots와 같은 순서)을 함께 받는다.
 * 갤러리에서 여러 장을 고르면 지금 단계의 남은 칸에만 채운다 (서류·차량 사진이 섞이지 않게).
 */
export default function OrderCamera() {
  const { id, phase, slots, labels } = useLocalSearchParams<{ id: string; phase: Phase; slots: string; labels?: string }>();
  const { add } = usePhotoQueue();
  const [todo, setTodo] = useState(() => parseSteps(slots ?? '', phase));
  const [names] = useState<Record<string, string>>(() => {
    const ls = (labels ?? '').split('|');
    return Object.fromEntries(parseSteps(slots ?? '', phase).map((s, i) => [`${s.phase}:${s.slot}`, ls[i] || '서류']));
  });
  const current = todo[0];
  // 차 사진은 휴대폰 기본 카메라, 서류는 (안드로이드면) 문서 스캐너를 바로 연다.
  // 취소하면 앱 카메라 화면(찍기·스캔·갤러리)이 남는다.
  const opened = useRef('');
  const canScan = current?.phase === 'docs' && Platform.OS === 'android';
  useEffect(() => {
    const key = current ? `${current.phase}:${current.slot}:${todo.length}` : '';
    if (!current || (current.phase === 'docs' && !canScan) || opened.current === key) return;
    opened.current = key;
    if (canScan) void scan().catch(e => console.warn('문서 스캐너 오류', e));
    else void phoneCamera().catch(e => console.warn('휴대폰 카메라 오류', e));
  });
  if (!current) return null;
  const isExtra = current.phase === 'extra';
  const label = isExtra ? '추가 사진'
    : current.phase === 'docs' ? `서류 · ${names[`docs:${current.slot}`]}`
    : `${current.phase === 'pickup' ? '출발' : '도착'} · ${SLOT_LABEL[current.slot as Slot]}${current.slot === 'dashboard' ? ' (주행거리·연료 보이게)' : ''}`;
  async function phoneCamera() {
    const ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker');
    const r = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    if (r.canceled || !r.assets[0]) return;
    const a = r.assets[0];
    // AI 경고에서 [다시 찍기]를 고르면 휴대폰 카메라를 다시 연다
    if (await shot(a.uri, { width: a.width, height: a.height }) === 'retake') await phoneCamera();
  }
  async function scan() {
    const r = await scanDocument();
    if (r === 'canceled') return;
    if (r === 'unavailable') {
      Alert.alert('스캐너를 쓸 수 없어요', '[찍기] 버튼으로 찍어 주세요.', [{ text: '확인' }]);
      return;
    }
    await add({ uri: r.uri, width: r.width, height: r.height },
      { kind: 'photo', orderId: id, phase: 'docs', slot: current!.slot, source: 'scanner' });
    next(1);
  }
  // 앱 카메라든 휴대폰 카메라든 찍은 한 장을 올린다
  const shot = async (uri: string, size: { width: number; height: number }) => {
    const ai = isExtra ? null : await carCheck(current, uri, size.width, size.height);
    if (ai === 'retake') return 'retake';
    await add({ uri, ...size }, { kind: 'photo', orderId: id, phase: current.phase, slot: isExtra ? null : current.slot,
      aiWarning: ai });
    next(1);
  };
  const next = (done: number) => {
    const rest = todo.slice(done);
    if (rest.length === 0) router.back();
    else setTodo(rest);
  };

  return (
    <CameraCapture key={`${current.phase}:${current.slot}`} label={`${label}${todo.length > 1 ? `  (남은 ${todo.length}장)` : ''}`}
      frame={isExtra ? undefined : current.phase === 'docs' ? 'doc' : 'car'}
      onCancel={() => router.back()}
      onGallery={async () => {
        // 갤러리 모듈이 없는 옛 개발용 앱에서도 카메라 화면이 죽지 않게, 누를 때만 불러온다
        let ImagePicker: typeof import('expo-image-picker');
        try { ImagePicker = require('expo-image-picker') as typeof import('expo-image-picker'); } catch {
          Alert.alert('앱을 새로 설치해 주세요', '갤러리에서 고르려면 새 버전 앱이 필요해요.', [{ text: '확인' }]);
          return;
        }
        // 고른 순서대로 지금 단계의 남은 칸에 채운다 (추가 사진은 장수 제한 없음)
        const run = galleryRun(todo);
        const r = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'], allowsMultipleSelection: true, orderedSelection: true,
          selectionLimit: isExtra ? 0 : run, quality: 1,
        });
        if (r.canceled) return;
        const picked = isExtra ? r.assets : r.assets.slice(0, run);
        for (const [n, a] of picked.entries()) {
          const step = todo[n]!;
          // 경고 있는 사진마다 묻고, 다시 찍기면 그 칸부터 (앞 칸은 이미 올림)
          const ai = isExtra ? null : await carCheck(step, a.uri, a.width, a.height);
          if (ai === 'retake') { next(n); return; }
          await add({ uri: a.uri, width: a.width, height: a.height },
            { kind: 'photo', orderId: id, phase: step.phase, slot: isExtra ? null : step.slot, source: 'gallery',
              aiWarning: ai });
        }
        next(isExtra ? todo.length : picked.length);
      }}
      onScan={canScan ? scan : undefined}
      onPhoneCamera={current.phase === 'docs' ? undefined : phoneCamera}
      onShot={async (uri, size) => { await shot(uri, size); }} />
  );
}
