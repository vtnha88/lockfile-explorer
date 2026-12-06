import { tr } from '../../shared/i18n.js';
import { licenseFlag } from '../../shared/license.js';
import { Badge } from '../ui/index.jsx';

const FLAG = {
  copyleft: ['border-red-500/40 text-red-300', () => tr('copyleft — kiểm tra điều khoản', 'copyleft — check the terms')],
  weak: ['border-amber-500/40 text-amber-300', () => tr('copyleft yếu', 'weak copyleft')],
  custom: ['border-amber-500/40 text-amber-300', () => tr('license riêng', 'custom license')],
  none: ['border-amber-500/40 text-amber-300', () => tr('không khai báo license', 'no license declared')],
};

/** License from the lockfile, else from the registry (labelled), with a flag when it needs a look. */
export default function LicenseValue({ lock, info }) {
  const fromRegistry = !lock && info.status !== 'loading' ? info.license : '';
  const value = lock || fromRegistry;
  const known = !!lock || info.status === 'ok' || info.status === 'nosize';
  const flag = known ? licenseFlag(value) : null;
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {value ? <span>{value}</span> : (
        <span className="text-neutral-500">
          {info.status === 'loading' ? '…' : known ? tr('không có', 'none') : tr('không ghi trong lockfile', 'not recorded in lockfile')}
        </span>
      )}
      {fromRegistry && <span className="text-[11px] text-neutral-500">(registry)</span>}
      {flag && <Badge className={FLAG[flag][0]}>{FLAG[flag][1]()}</Badge>}
    </span>
  );
}
