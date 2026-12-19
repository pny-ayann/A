import { Directory, File, Paths } from 'expo-file-system';
import { supabase } from '@/lib/supabase';

/** 빈 양식 사진(캐피탈 서류 먼저, 그다음 탁송업체 공통 서류)을 순서대로 내려받아 휴대폰 공유 창(모바일팩스·메일·문자)으로 넘긴다.
 *  한 장이라도 못 받으면 넘기지 않는다(빠진 장 있는 팩스 방지). */
export async function shareForms(capitalId: string, companyId: string): Promise<'none' | 'shared'> {
  const [cap, com] = await Promise.all([
    supabase.from('capital_forms').select('path').eq('company_id', capitalId).order('seq'),
    supabase.from('company_forms').select('path').eq('company_id', companyId).order('seq'),
  ]);
  const error = cap.error ?? com.error;
  if (error) throw new Error(error.message);
  const paths = [...(cap.data ?? []), ...(com.data ?? [])].map(r => r.path as string);
  if (!paths.length) return 'none';
  const signed = await supabase.storage.from('capital-examples').createSignedUrls(paths, 600);
  if (signed.error) throw new Error(signed.error.message);
  const dir = new Directory(Paths.cache, 'forms');
  if (dir.exists) dir.delete();
  dir.create();
  const files = await Promise.all(signed.data.map((s, i) => {
    if (!s.signedUrl) throw new Error('양식 파일을 찾지 못했어요. 관제에 물어봐 주세요.');
    return File.downloadFileAsync(s.signedUrl, new File(dir, `form-${i + 1}.jpg`));
  }));
  // 누를 때만 불러온다: 이 기능이 없는 옛 앱·웹 미리보기에서 화면 전체가 죽지 않게
  const Share = await import('react-native-share').then(m => m.default).catch(() => {
    throw new Error('이 기능은 앱을 새로 설치해야 써요.');
  });
  await Share.open({ urls: files.map(f => f.uri), type: 'image/jpeg', failOnCancel: false });
  return 'shared';
}
