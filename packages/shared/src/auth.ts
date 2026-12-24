/** 로그인 아이디를 Supabase Auth용 이메일로 바꾼다. */
export function loginIdToEmail(loginId: string): string {
  const id = loginId.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(id)) throw new Error('INVALID_LOGIN_ID');
  return `${id}@takson.local`;
}

/** 로그인 실패 안내. 서버에 닿지 못한 것(인터넷 끊김·서버 점검)과 비밀번호가 틀린 것을 나눈다 */
export function loginErrorMessage(e: { name?: string } | null): string {
  return e?.name === 'AuthRetryableFetchError'
    ? '서버에 연결하지 못했어요. 인터넷 연결을 확인하고 다시 눌러 주세요.'
    : '아이디나 비밀번호가 맞지 않아요.';
}
