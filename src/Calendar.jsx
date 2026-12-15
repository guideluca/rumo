import { useEffect, useRef, useState } from 'react';
import { AREAS, rgba, todayISO, addDays, startOfWeek, wdShort, dayNum, fromISO, toISO, timeToMin, fmtShort } from './lib.js';
import { loadEvents } from './store.js';
import { Icon } from './ui.jsx';

const H0 = 6, H1 = 24;
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const WD_LONG = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const WD_LETTER = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const VIEWS = [['dia', 'Dia'], ['semana', 'Semana'], ['mes', 'Mês']];

function useNarrow(q = '(max-width: 860px)') {
  const [m, setM] = useState(() => window.matchMedia(q).matches);
  useEffect(() => {
    const mq = window.matchMedia(q);
    const f = () => setM(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [q]);
  return m;
}

const monthStart = (iso) => iso.slice(0, 8) + '01';
const addMonth = (iso, n) => {
  const d = fromISO(monthStart(iso));
  d.setMonth(d.getMonth() + n);
  return toISO(d);
};

// Itens de um dia: eventos do Google Agenda + tarefas do Rumo, em ordem de horário
function itemsOf(d, tasks, events) {
  const evs = events.filter((e) => e.date === d && !e.taskId).map((e) => ({ key: e.id, title: e.title, start: e.start, end: e.end, color: '#9AA8C7', cal: true }));
  const tks = tasks.filter((x) => x.date === d).map((x) => ({ key: x.id, title: x.title, start: x.start, end: x.end, color: AREAS[x.area] || '#9AA8C7', done: x.status === 'feito', task: x }));
  return [...evs, ...tks].sort((a, b) => (a.start || '00:00').localeCompare(b.start || '00:00'));
}

export default function Calendar({ tasks, events, onOpen, onNew }) {
  const t = todayISO();
  const narrow = useNarrow();
  const [view, setViewState] = useState(() => localStorage.getItem('rumo.calView') || 'semana');
  const [cur, setCur] = useState(t);
  const [dir, setDir] = useState(0); // direção da animação ao trocar de período
  const setView = (v) => { localStorage.setItem('rumo.calView', v); setViewState(v); };

  // período visível
  const w0 = startOfWeek(cur);
  const m0 = monthStart(cur);
  const gridStart = startOfWeek(m0);
  const range = view === 'dia' ? [cur, cur] : view === 'semana' ? [w0, addDays(w0, 6)] : [gridStart, addDays(gridStart, 41)];
  useEffect(() => { loadEvents(range[0], range[1]); }, [range[0], range[1]]);

  const step = (n) => {
    setDir(n);
    if (view === 'dia') setCur(addDays(cur, n));
    else if (view === 'semana') setCur(addDays(cur, 7 * n));
    else setCur(addMonth(cur, n));
  };
  const openDay = (d) => { setCur(d); setView('dia'); setDir(0); };

  // deslizar para os lados troca o período (como no Google Agenda)
  const sx = useRef(null);
  const onDown = (e) => { if (e.pointerType !== 'mouse') sx.current = [e.clientX, e.clientY]; };
  const onUp = (e) => {
    if (!sx.current) return;
    const dx = e.clientX - sx.current[0], dy = e.clientY - sx.current[1];
    sx.current = null;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) step(dx < 0 ? 1 : -1);
  };

  const c = fromISO(cur);
  const title =
    view === 'mes' ? `${MONTHS[c.getMonth()]} ${c.getFullYear()}`
    : view === 'semana' ? (() => { const a = fromISO(w0), b = fromISO(addDays(w0, 6)); return a.getMonth() === b.getMonth() ? `${MONTHS[a.getMonth()]} ${a.getFullYear()}` : `${MONTHS[a.getMonth()].slice(0, 3)} – ${MONTHS[b.getMonth()].slice(0, 3)} ${b.getFullYear()}`; })()
    : `${WD_LONG[c.getDay()]}, ${c.getDate()} de ${MONTHS[c.getMonth()]}`;

  return (
    <div className="cal">
      <div className="cal-bar">
        <div className="cal-nav">
          <button className="btn ghost sm" onClick={() => { setDir(0); setCur(t); }}>Hoje</button>
          <button className="icon-btn" aria-label="Anterior" onClick={() => step(-1)}><Icon d="chevL" /></button>
          <button className="icon-btn" aria-label="Próximo" onClick={() => step(1)}><Icon d="chevR" /></button>
          <h2 className="cal-title">{title.charAt(0).toUpperCase() + title.slice(1)}</h2>
        </div>
        <div className="seg cal-views" role="tablist" aria-label="Visualização">
          {VIEWS.map(([k, l]) => (
            <button key={k} role="tab" aria-selected={view === k} className={view === k ? 'on' : ''} onClick={() => setView(k)}>{l}</button>
          ))}
        </div>
      </div>

      <div className="cal-body" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => (sx.current = null)}>
        <div key={view + range[0]} className={'cal-anim ' + (dir > 0 ? 'from-right' : dir < 0 ? 'from-left' : 'fade')}>
          {view === 'mes' ? (
            <Month gridStart={gridStart} month={c.getMonth()} today={t} tasks={tasks} events={events} narrow={narrow} onDay={openDay} onOpen={onOpen} />
          ) : (
            <TimeGrid days={view === 'dia' ? [cur] : Array.from({ length: 7 }, (_, i) => addDays(w0, i))} today={t} tasks={tasks} events={events} narrow={narrow} single={view === 'dia'} onDay={openDay} onOpen={onOpen} onNew={onNew} />
          )}
        </div>
      </div>
      <p className="hint">{narrow ? 'Deslize para os lados para mudar o período. ' : ''}Tracejado: eventos do Google Agenda. Coloridos: suas tarefas.</p>
    </div>
  );
}

function TimeGrid({ days, today, tasks, events, narrow, single, onDay, onOpen, onNew }) {
  const ROW = narrow ? 48 : 44;
  const scroller = useRef(null);
  const hours = Array.from({ length: H1 - H0 }, (_, i) => H0 + i);
  const now = new Date();
  const nowTop = ((now.getHours() * 60 + now.getMinutes()) / 60 - H0) * ROW;

  // abre já perto do horário atual (ou das 8h), como o Google Agenda
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const target = days.includes(today) ? Math.max(0, nowTop - 120) : (8 - H0) * ROW;
    el.scrollTop = target;
  }, [days.join(), narrow]);

  const block = (start, end) => {
    const s = timeToMin(start) / 60, e = end ? timeToMin(end) / 60 : s + 1;
    return { top: Math.max(0, (s - H0) * ROW) + 1, height: Math.max(narrow ? 20 : 22, (Math.min(e, H1) - Math.max(s, H0)) * ROW - 3) };
  };

  return (
    <div className={'tg' + (single ? ' single' : '') + (narrow ? ' narrow' : '')}>
      {/* cabeçalho dos dias + itens de dia inteiro */}
      <div className="tg-head">
        <div className="tg-gutter" />
        {days.map((d) => {
          const allDay = itemsOf(d, tasks, events).filter((x) => !x.start && !x.done);
          const dt = fromISO(d);
          return (
            <div key={d} className={'tg-dayhead' + (d === today ? ' today' : '')}>
              <button className="tg-date" onClick={() => !single && onDay(d)} aria-label={`Abrir ${fmtShort(d)}`}>
                <span>{single ? WD_LONG[dt.getDay()].slice(0, 3) : narrow ? WD_LETTER[(dt.getDay() + 6) % 7] : wdShort(d)}</span>
                <strong>{dayNum(d)}</strong>
              </button>
              <div className="tg-allday">
                {allDay.slice(0, single ? 6 : narrow ? 2 : 3).map((x) => (
                  <button key={x.key} className="chip-ev" style={{ background: rgba(x.color, 0.18), color: x.color }} onClick={() => x.task && onOpen(x.task)} title={x.title}>
                    {x.title}
                  </button>
                ))}
                {allDay.length > (single ? 6 : narrow ? 2 : 3) && <span className="more">+{allDay.length - (single ? 6 : narrow ? 2 : 3)}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* grade de horários */}
      <div className="tg-scroll" ref={scroller}>
        <div className="tg-grid" style={{ height: (H1 - H0) * ROW }}>
          <div className="tg-gutter">
            {hours.map((h) => (
              <div key={h} className="tg-hour" style={{ height: ROW }}>{h === H0 ? '' : narrow ? `${h}` : `${String(h).padStart(2, '0')}:00`}</div>
            ))}
          </div>
          {days.map((d) => {
            const items = itemsOf(d, tasks, events).filter((x) => x.start);
            return (
              <div key={d} className={'tg-col' + (d === today ? ' today' : '')} style={{ backgroundSize: `100% ${ROW}px` }}
                onDoubleClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  const h = Math.floor((e.clientY - r.top) / ROW) + H0;
                  onNew({ date: d, start: `${String(h).padStart(2, '0')}:00`, end: `${String(Math.min(23, h + 1)).padStart(2, '0')}:00`, status: 'afazer' });
                }}>
                {items.map((x) => {
                  const st = block(x.start, x.end);
                  const Tag = x.task ? 'button' : 'div';
                  return (
                    <Tag key={x.key} className={'ev2' + (x.cal ? ' gcal' : '') + (x.done ? ' done' : '')}
                      style={{ ...st, background: x.cal ? 'transparent' : rgba(x.color, narrow ? 0.85 : 0.16), borderColor: x.cal ? 'rgba(143,179,198,0.35)' : rgba(x.color, 0.6), color: x.cal || !narrow ? 'var(--text)' : '#0F1C22' }}
                      onClick={() => x.task && onOpen(x.task)} title={`${x.title} · ${x.start}${x.end ? '–' + x.end : ''}`}>
                      <b>{x.title}</b>
                      {st.height > 34 && <em>{x.start}{x.end ? `–${x.end}` : ''}</em>}
                    </Tag>
                  );
                })}
                {d === today && nowTop > 0 && nowTop < (H1 - H0) * ROW && <div className="now" style={{ top: nowTop }}><span /></div>}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Month({ gridStart, month, today, tasks, events, narrow, onDay, onOpen }) {
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  // tira a 6ª semana quando ela é toda do mês seguinte
  const weeks = fromISO(cells[35]).getMonth() !== month ? 5 : 6;
  const max = narrow ? 3 : 4;
  return (
    <div className={'month' + (narrow ? ' narrow' : '')}>
      <div className="month-wd">
        {['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'].map((w, i) => <span key={w}>{narrow ? WD_LETTER[i] : w}</span>)}
      </div>
      <div className="month-grid" style={{ gridTemplateRows: `repeat(${weeks}, minmax(${narrow ? 78 : 110}px, 1fr))` }}>
        {cells.slice(0, weeks * 7).map((d) => {
          const dt = fromISO(d);
          const items = itemsOf(d, tasks, events);
          return (
            <div key={d} className={'mcell' + (dt.getMonth() !== month ? ' other' : '') + (d === today ? ' today' : '')} onClick={() => onDay(d)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && onDay(d)} aria-label={`${fmtShort(d)}, ${items.length} item(ns)`}>
              <span className="mnum">{dt.getDate()}</span>
              {items.slice(0, max).map((x) => (
                <span key={x.key} className={'mitem' + (x.cal ? ' gcal' : '') + (x.done ? ' done' : '')}
                  style={narrow ? { background: x.cal ? 'rgba(143,179,198,0.22)' : rgba(x.color, 0.85), color: x.cal ? 'var(--soft)' : '#0F1C22' } : { color: 'var(--text)' }}
                  onClick={(e) => { if (x.task && !narrow) { e.stopPropagation(); onOpen(x.task); } }}>
                  {!narrow && <i style={{ background: x.color }} />}
                  {!narrow && x.start && <small>{x.start}</small>}
                  {x.title}
                </span>
              ))}
              {items.length > max && <span className="more">+{items.length - max}</span>}
            </div>
          );
        })}
      </div>
    </div>
  );
}
