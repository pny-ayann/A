'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { isActive } from '@/lib/nav';

/** 왼쪽 메뉴 한 줄. 지금 화면이면 노란 바탕 */
export function NavLink({ href, except, children }: { href: string; except?: string[]; children: ReactNode }) {
  const on = isActive(usePathname(), href, except);
  return (
    <Link href={href} aria-current={on ? 'page' : undefined}
      className={`flex items-center rounded px-3 py-1.5 font-bold ${on ? 'bg-plate text-ink' : 'hover:bg-ink-2'}`}>
      {children}
    </Link>
  );
}
