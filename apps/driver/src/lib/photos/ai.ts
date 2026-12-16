// 휴대폰 안 무료 AI(구글 ML Kit). 사진은 휴대폰 밖으로 나가지 않는다.
// 웹·Play 서비스 없는 폰에서도 죽지 않게 쓸 때 켜고, 실패·3초 넘음이면 검사 없음.
// import()로 부르면 개발용 앱이 찍는 순간 PC에서 코드를 받아 와, 와이파이 밖에서는 검사가 조용히 빠진다 → require
import { Image, Platform } from 'react-native';
import { carWarning, type AiWarning } from './aiRules';
import { smallCopy } from './image';
import { deleteLocal } from './uploader';

const LIMIT_MS = 3000;
const android = Platform.OS === 'android';

function withTimeout<T>(p: Promise<T>, ms = LIMIT_MS): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), ms);
    p.then(v => { clearTimeout(t); resolve(v); }, e => { clearTimeout(t); reject(e); });
  });
}

let modelReady = false;

/** 차 사진: 가장 큰 물체가 가장자리에 닿으면 'car_cut', 없으면 'no_car'. 못 돌리면 null(통과) */
export async function checkCar(uri: string, width: number, height: number): Promise<AiWarning | null> {
  if (!android) return null;
  let small: string | null = null;
  try {
    // 라이브러리가 사진의 회전 정보를 무시하므로 똑바로 세운 작은 사본으로 본다
    const copy = await smallCopy(uri, width, height);
    small = copy.uri;
    return await withTimeout((async () => {
      const od = require('@infinitered/react-native-mlkit-object-detection') as typeof import('@infinitered/react-native-mlkit-object-detection');
      if (!modelReady) {
        await od.loadDefaultModel({ detectorMode: 'singleImage', shouldEnableMultipleObjects: true, shouldEnableClassification: false });
        modelReady = true;
      }
      const found = await od.detectObjects('default', copy.uri);
      const big = found
        .map(o => ({ x: o.frame.origin.x, y: o.frame.origin.y, width: o.frame.size.x, height: o.frame.size.y }))
        .sort((a, b) => b.width * b.height - a.width * a.height)[0];
      const w = carWarning(big ?? null, copy.width, copy.height);
      if (__DEV__) console.log('AI 차 검사', w ?? '이상 없음', `${copy.width}x${copy.height}`, JSON.stringify(big ?? null), `물체 ${found.length}개`);
      return w;
    })());
  } catch (e) {
    console.warn('AI 차 검사를 못 했어요 (통과시킴)', e);
    return null;
  } finally { if (small) deleteLocal(small); }
}

const size = (uri: string) => new Promise<{ width: number; height: number }>((ok, no) =>
  Image.getSize(uri, (width, height) => ok({ width, height }), no));

/** 구글 문서 스캐너로 1장(스캐너 안 갤러리 가져오기 끔). 스캐너를 못 쓰면 'unavailable' → 지금 카메라로 */
export async function scanDocument(): Promise<{ uri: string; width: number; height: number } | 'canceled' | 'unavailable'> {
  if (!android) return 'unavailable';
  try {
    const ds = require('@infinitered/react-native-mlkit-document-scanner') as typeof import('@infinitered/react-native-mlkit-document-scanner');
    // 사람이 스캐너 화면을 쓰는 동안이라 시간 제한 없음
    const r = await ds.launchDocumentScannerAsync({
      pageLimit: 1, galleryImportAllowed: false,
      scannerMode: ds.ScannerModeOptions.FULL, resultFormats: ds.ResultFormatOptions.JPEG,
    });
    if (r.canceled) return 'canceled';
    const uri = r.pages?.[0];
    if (!uri) return 'canceled';
    return { uri, ...(await size(uri)) };
  } catch { return 'unavailable'; }
}
