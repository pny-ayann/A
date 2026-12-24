import type { OrderForm } from '@/lib/orders/form';

type Kind = Pick<OrderForm, 'kind' | 'docsDaeri'>;

/** 탁송·대리 중 하나를 고르고, 서류(★팩스★) 오더면 따로 체크 */
export function KindPicker({ value, onChange }: { value: Kind; onChange: (k: Kind) => void }) {
  const docs = value.kind === 'docs';
  const daeri = value.kind === 'daeri' || (docs && !!value.docsDaeri);
  const pick = (d: boolean, fax: boolean) => onChange({ kind: fax ? 'docs' : d ? 'daeri' : 'takson', docsDaeri: fax && d });
  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      <div role="radiogroup" aria-label="종류" className="flex gap-3">
        {[false, true].map(d => (
          <label key={String(d)} className="flex cursor-pointer items-center gap-1">
            <input type="radio" name="order-kind" checked={daeri === d} onChange={() => pick(d, docs)} />
            {d ? '대리' : '탁송'}
          </label>
        ))}
      </div>
      <label className="flex cursor-pointer items-center gap-1 border-l pl-3">
        <input type="checkbox" checked={docs} onChange={e => pick(daeri, e.target.checked)} />
        서류 (★팩스★)
      </label>
    </div>
  );
}
