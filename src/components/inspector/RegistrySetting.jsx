import { useState } from 'react';
import { tr } from '../../shared/i18n.js';
import { fmt } from '../../shared/format.js';
import { getRegistry, registryHost, setRegistry, isDefaultRegistry, clearCache, cacheSize } from '../../services/registry.js';

/** "Source: registry.npmjs.org · Change registry · Reset · Clear cache (N)" with an inline URL form. */
export default function RegistrySetting({ onChange }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [, rerender] = useState(0);

  const save = (url) => {
    if (!setRegistry(url)) { setInvalid(true); return; }
    setInvalid(false); setEditing(false); onChange();
  };

  if (editing) return (
    <form className="mt-2 flex items-center gap-1.5" onSubmit={(e) => { e.preventDefault(); save(value); }}>
      <input autoFocus value={value} onChange={(e) => { setValue(e.target.value); setInvalid(false); }} placeholder="https://registry.npmjs.org"
        aria-label={tr('Địa chỉ registry', 'Registry URL')} aria-invalid={invalid}
        className={`h-8 flex-1 rounded border bg-neutral-950 px-2 font-mono text-[12px] text-neutral-100 outline-none focus:border-blue-500 ${invalid ? 'border-red-500' : 'border-neutral-700'}`} />
      <button className="h-8 rounded bg-blue-500 px-2.5 text-[12px] font-medium text-white hover:bg-blue-600">{tr('Lưu', 'Save')}</button>
      <button type="button" onClick={() => setEditing(false)} className="h-8 rounded px-2 text-[12px] text-neutral-400 hover:text-neutral-100">{tr('Huỷ', 'Cancel')}</button>
    </form>
  );

  const cached = cacheSize();
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-500">
      <span>{tr('Nguồn', 'Source')}: <span className="font-mono text-neutral-400">{registryHost()}</span></span>
      <button onClick={() => { setValue(isDefaultRegistry() ? '' : getRegistry()); setEditing(true); }} className="text-blue-400 hover:underline">{tr('Đổi registry', 'Change registry')}</button>
      {!isDefaultRegistry() && <button onClick={() => save('')} className="text-blue-400 hover:underline">{tr('Về mặc định', 'Reset')}</button>}
      {cached > 0 && (
        <button onClick={() => { clearCache(); rerender((x) => x + 1); onChange(); }} title={tr('Số liệu đã lưu trên máy này', 'Figures stored on this device')}
          className="text-neutral-400 hover:text-neutral-100 hover:underline">{tr(`Xoá cache (${fmt(cached)})`, `Clear cache (${fmt(cached)})`)}</button>
      )}
    </div>
  );
}
