import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { NavLink } from '@/components/NavLink';
import { canSettle } from '@/lib/auth/gate';
import { getStaffProfile } from '@/lib/supabase/server';
import { logout } from '../login/actions';

const staffMenu = [
  { href: '/orders', label: '오더 관제판' },
  { href: '/orders/new', label: '오더 접수' },
  { href: '/fuel', label: '주유비 청구' },
];
/** settle: 정산 등급도 보는 메뉴 */
const adminMenu: { href: string; label: string; settle?: boolean }[] = [
  { href: '/admin/companies', label: '업체 관리', settle: true },
  { href: '/admin/drivers', label: '기사 관리', settle: true },
  { href: '/admin/wallets', label: '충전금', settle: true },
  { href: '/admin/withdrawals', label: '출금 신청', settle: true },
  { href: '/admin/vbank', label: '가상계좌', settle: true },
  { href: '/admin/billing', label: '업체 정산', settle: true },
  { href: '/admin/staff', label: '직원 계정' },
  { href: '/admin/fares', label: '요금표·미션' },
  { href: '/admin/capital', label: '캐피탈·서류 예시' },
  { href: '/admin/settings', label: '운영 설정' },
  { href: '/admin/audit', label: '변경 기록' },
];

export default async function StaffLayout({ children }: { children: ReactNode }) {
  const me = await getStaffProfile();
  if (!me) redirect('/login');
  const isAdmin = me.staff_level === 'admin';
  const settle = canSettle(me.staff_level);
  return (
    <div className="flex min-h-screen">
      <nav className="flex w-52 shrink-0 flex-col bg-ink p-4 text-slate-100">
        <div className="mb-6"><span className="plate text-lg">탁송 관제</span></div>
        {staffMenu.map(m => <NavLink key={m.href} href={m.href} except={m.href === '/orders' ? ['/orders/new'] : undefined}>{m.label}</NavLink>)}
        {!settle && (
          <>
            <NavLink href="/admin/drivers">기사 조회</NavLink>
            <NavLink href="/admin/companies">업체 조회</NavLink>
          </>
        )}
        {settle && (
          <>
            <div className="mt-6 mb-1 px-2 text-xs text-slate-400">{isAdmin ? '관리자' : '정산'}</div>
            {adminMenu.filter(m => isAdmin || m.settle).map(m => <NavLink key={m.href} href={m.href}>{m.label}</NavLink>)}
          </>
        )}
        <div className="mt-auto pt-6 text-sm">
          <div>{me.name}</div>
          <div className="text-xs text-slate-400">{isAdmin ? '관리자' : settle ? '정산' : '일반 관제'}</div>
          <form action={logout}><button className="mt-2 text-xs text-slate-300 underline">로그아웃</button></form>
        </div>
      </nav>
      <main className="min-w-0 flex-1 p-6">{children}</main>
    </div>
  );
}
