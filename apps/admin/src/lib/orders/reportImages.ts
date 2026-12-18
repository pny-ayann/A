'use server';
import sharp from 'sharp';
import { getStaffProfile, serverClient } from '@/lib/supabase/server';
import { reportPaths } from './kakaoReport';

// 단톡방에 남는 링크: 차량 사진은 30일, 개인정보가 있는 서류는 7일만 열린다
const CAR_URL_SEC = 60 * 60 * 24 * 30;
const DOC_URL_SEC = 60 * 60 * 24 * 7;
const BUCKET = 'order-photos';

type Tile = { buf: Buffer; left: number; top: number; width: number; height: number; fit: 'cover' | 'contain' };

async function collage(width: number, height: number, tiles: Tile[]) {
  const layers = await Promise.all(tiles.map(async t => ({
    input: await sharp(t.buf).rotate().resize(t.width, t.height, { fit: t.fit, background: '#ffffff' }).toBuffer(),
    left: t.left, top: t.top,
  })));
  return sharp({ create: { width, height, channels: 3, background: '#ffffff' } }).composite(layers).jpeg({ quality: 80 }).toBuffer();
}

/** 운행보고 카톡 버튼용: 출발 차량 사진·서류 사진을 각각 한 장으로 합쳐 올리고 링크를 돌려준다 */
export async function makeReportLinks(orderId: string): Promise<{ ok: true; car: string; docs: string | null } | { ok: false; message: string }> {
  if (!(await getStaffProfile())) return { ok: false, message: '직원만 보낼 수 있어요.' };
  const supabase = await serverClient();
  const [photos, docs] = await Promise.all([
    supabase.from('order_photos').select('phase, slot, path, rejected_reason').eq('order_id', orderId).order('created_at'),
    supabase.from('order_documents').select('slot, path, status').eq('order_id', orderId),
  ]);
  if (photos.error || docs.error) return { ok: false, message: '사진 목록을 읽지 못했어요.' };
  const paths = reportPaths(photos.data, docs.data);
  if (!paths.car.length) return { ok: false, message: '출발 사진이 없어요.' };

  const load = async (path: string) => {
    const { data, error } = await supabase.storage.from(BUCKET).download(path);
    if (error || !data) throw new Error(path);
    return Buffer.from(await data.arrayBuffer());
  };
  const upload = async (name: string, buf: Buffer, sec: number) => {
    const path = `${orderId}/report/${name}-${Date.now()}.jpg`;
    const up = await supabase.storage.from(BUCKET).upload(path, buf, { contentType: 'image/jpeg' });
    if (up.error) throw up.error;
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, sec);
    if (error || !data) throw error ?? new Error('sign');
    return data.signedUrl;
  };

  try {
    // 차량: 첫 장(정면)을 위에 크게, 나머지는 아래에 3칸씩
    const [first, ...rest] = await Promise.all(paths.car.map(load));
    const carImg = await collage(1200, 900 + Math.ceil(rest.length / 3) * 300, [
      { buf: first!, left: 0, top: 0, width: 1200, height: 900, fit: 'cover' },
      ...rest.map((buf, i) => ({ buf, left: (i % 3) * 400, top: 900 + Math.floor(i / 3) * 300, width: 400, height: 300, fit: 'cover' as const })),
    ]);
    // 서류: 글씨가 잘리지 않게 줄이기만 해서 2칸씩
    const docBufs = await Promise.all(paths.docs.map(load));
    const docImg = docBufs.length
      ? await collage(Math.min(docBufs.length, 2) * 800, Math.ceil(docBufs.length / 2) * 1100,
          docBufs.map((buf, i) => ({ buf, left: (i % 2) * 800, top: Math.floor(i / 2) * 1100, width: 800, height: 1100, fit: 'contain' as const })))
      : null;
    const [car, docUrl] = await Promise.all([
      upload('car', carImg, CAR_URL_SEC),
      docImg ? upload('docs', docImg, DOC_URL_SEC) : Promise.resolve(null),
    ]);
    return { ok: true, car, docs: docUrl };
  } catch {
    return { ok: false, message: '사진을 합치지 못했어요. 잠시 뒤 다시 눌러 주세요.' };
  }
}
