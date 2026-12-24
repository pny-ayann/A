export type OrderStatus = 'open' | 'assigned' | 'arrived_pickup' | 'driving' | 'completed' | 'cancelled';
export type OrderKind = 'takson' | 'docs' | 'daeri';
export const KIND_LABEL: Record<OrderKind, string> = { takson: '탁송', docs: '서류탁송', daeri: '대리' };
/** 서류 오더는 탁송·대리까지 함께: ★팩스★ 대리 */
export const kindLabel = (kind: OrderKind, docsDaeri?: boolean) =>
  kind === 'docs' ? `★팩스★ ${docsDaeri ? '대리' : '탁송'}` : KIND_LABEL[kind];
/** 서류 사진 칸 상태: 관제 확인 중 / 인정 / 불인정 */
export type DocStatus = 'pending' | 'approved' | 'rejected';
export type PaymentMethod = 'cash' | 'postpaid';
export type DispatchMode = 'open' | 'staff_only';
export type PhotoPhase = 'pickup' | 'dropoff' | 'extra';
export type PhotoSlot = 'front' | 'back' | 'left' | 'right' | 'dashboard' | 'key';
export type UserRole = 'driver' | 'customer' | 'staff';
export type StaffLevel = 'admin' | 'operator';
export type DriverStatus = 'pending' | 'active' | 'suspended';
export type FuelBilling = 'customer' | 'company';
export type AmendReason = 'dropoff_change' | 'waypoint_added' | 'mission_added';
export type Transmission = 'auto' | 'manual';

export const REQUIRED_SLOTS: readonly PhotoSlot[] = ['front', 'back', 'left', 'right', 'dashboard', 'key'];
