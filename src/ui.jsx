import { useEffect } from 'react';
import { AREAS, PRIORITIES, rgba } from './lib.js';

export const ICONS = {
  sun: 'M12 3v2M12 19v2M5 12H3M21 12h-2M6.3 6.3l1.4 1.4M16.3 16.3l1.4 1.4M6.3 17.7l1.4-1.4M16.3 7.7l1.4-1.4M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8z',
  board: 'M4 4h4v16H4zM10 4h4v10h-4zM16 4h4v6h-4z',
  inbox: 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 2h6l1-2h5',
  plane: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  pulse: 'M3 12h4l2-5 4 10 2-5h6',
  wallet: 'M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3zM3 7l12-3v3M16 14h2',
  link: 'M9 15l6-6M10 6l1-1a4 4 0 0 1 6 6l-1 1M14 18l-1 1a4 4 0 0 1-6-6l1-1',
  plus: 'M12 5v14M5 12h14',
  search: 'M11 4a7 7 0 1 0 0 14a7 7 0 1 0 0-14zM20 20l-3.5-3.5',
  cal: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4',
  check: 'M4 12l5 5L20 6',
  x: 'M6 6l12 12M18 6L6 18',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  alert: 'M12 8v5M12 16.5v.5M10.3 3.9L2 18a2 2 0 0 0 1.7 3h16.6a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z',
  flag: 'M4 21V4M4 4h12l-2 4 2 4H4',
  chevL: 'M15 6l-6 6 6 6',
  chevR: 'M9 6l6 6-6 6',
  bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8M10 20a2 2 0 0 0 4 0',
  mail: 'M3 5h18v14H3zM3 7l9 6 9-6',
  refresh: 'M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4',
  external: 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6',
  menu: 'M4 7h16M4 12h16M4 17h16',
  help: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17v.5',
  repeat: 'M4 12a8 8 0 0 1 14-5.3M20 4v4h-4M20 12a8 8 0 0 1-14 5.3M4 20v-4h4',
};

export function Icon({ d, size = 18, color = 'currentColor', width = 1.5 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={ICONS[d] || d} />
    </svg>
  );
}

export function AreaChip({ area }) {
  const c = AREAS[area] || '#9AA8C7';
  return (
    <span className="chip" style={{ borderColor: rgba(c, 0.45), color: c }}>
      {area}
    </span>
  );
}

export function PrioDot({ priority, label = true }) {
  const p = PRIORITIES[priority] || PRIORITIES.media;
  return (
    <span className="prio">
      <span className="dot" style={{ background: p.color }} />
      {label && p.label}
    </span>
  );
}

export function Toggle({ on, onChange, label }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className={'toggle' + (on ? ' on' : '')} onClick={() => onChange(!on)}>
      <span />
    </button>
  );
}

export function Check({ on, onChange, color = '#4E7589', label }) {
  return (
    <button type="button" className="check" aria-pressed={on} aria-label={label} style={{ borderColor: color, background: on ? color : 'transparent' }} onClick={() => onChange(!on)}>
      {on && <Icon d="check" size={13} color="#0F1C22" width={2} />}
    </button>
  );
}

export function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={'modal' + (wide ? ' wide' : '')} role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" aria-label="Fechar" onClick={onClose}>
            <Icon d="x" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Ring({ value, total, size = 58 }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div className="ring" style={{ width: size, height: size, background: `conic-gradient(#8FB3C6 0 ${pct}%, rgba(143,179,198,0.16) ${pct}% 100%)`, '--pct': pct }}>
      <div>
        <strong>
          {value}/{total}
        </strong>
        <span>feitas</span>
      </div>
    </div>
  );
}

export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

export const SCOPES = [
  { id: 'tudo', label: 'Tudo' },
  { id: 'pessoal', label: 'Pessoal' },
  { id: 'trabalho', label: 'Trabalho' },
];
export function ScopeSwitch({ value, onChange, className = '' }) {
  const i = SCOPES.findIndex((x) => x.id === value);
  return (
    <div className={'scope ' + className} role="tablist" aria-label="Ver tarefas de">
      <span className="scope-pill" style={{ transform: `translateX(${i * 100}%)` }} />
      {SCOPES.map((x) => (
        <button key={x.id} role="tab" aria-selected={value === x.id} className={value === x.id ? 'on' : ''} onClick={() => onChange(x.id)}>
          {x.label}
        </button>
      ))}
    </div>
  );
}
