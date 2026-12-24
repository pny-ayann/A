import { loginErrorMessage, loginIdToEmail } from './auth';

test('아이디를 이메일로', () => { expect(loginIdToEmail(' Kim01 ')).toBe('kim01@takson.local'); });
test('허용하지 않는 문자는 거부', () => { expect(() => loginIdToEmail('김기사')).toThrow('INVALID_LOGIN_ID'); });
test('인터넷이 끊기면 비밀번호가 틀렸다고 하지 않는다', () => {
  expect(loginErrorMessage({ name: 'AuthRetryableFetchError' })).toContain('인터넷');
  expect(loginErrorMessage({ name: 'AuthApiError' })).toBe('아이디나 비밀번호가 맞지 않아요.');
});
