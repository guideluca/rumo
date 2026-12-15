import { useEffect } from 'react';
import { AREAS, todayISO, addDays, startOfWeek, fmtLong, wdShort, dayNum, relDue, PRIORITIES } from './lib.js';
import { useStore, upsert, loadEvents } from './store.js';
import { Ring, Check, Empty, AreaChip } from './ui.jsx';
import { QuickAdd } from './Planner.jsx';

export default function Today({ onOpen }) {
  const s = useStore();
  const t = todayISO();
  useEffect(() => { const w = startOfWeek(t); loadEvents(w, addDays(w, 6)); }, [t]);
  const todays = s.tasks.filter((x) => x.date === t);
  const doneCount = todays.filter((x) => x.status === 'feito').length;
  const agenda = [
    ...s.events.filter((e) => e.date === t && !e.taskId).map((e) => ({ key: e.id, time: e.start || 'Dia todo', title: e.title, sub: e.calendar || 'Google Agenda', color: '#9AA8C7' })),
    ...todays.filter((x) => x.start).map((x) => ({ key: x.id, time: x.start, title: x.title, sub: x.area, color: AREAS[x.area], task: x })),
  ].sort((a, b) => a.time.localeCompare(b.time));
  const rank = (x) => Object.keys(PRIORITIES).indexOf(x.priority);
  const focus = s.tasks
    .filter((x) => x.status !== 'feito' && ((x.date && x.date <= t) || x.priority === 'alta'))
    .sort((a, b) => rank(a) - rank(b) || (a.date || '9').localeCompare(b.date || '9'))
    .slice(0, 8);
  const strip = Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(t), i));

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow-text">{fmtLong(t)}</span>
          <h1>Hoje</h1>
        </div>
        <Ring value={doneCount} total={todays.length} />
      </header>
      <div className="strip">
        {strip.map((d) => (
          <div key={d} className={'strip-day' + (d === t ? ' on' : '')}>
            <span>{wdShort(d)}</span>
            <strong>{dayNum(d)}</strong>
          </div>
        ))}
      </div>
      <QuickAdd onOpen={onOpen} />
      <div className="two">
        <section className="panel">
          <h2>Agenda</h2>
          {agenda.length ? (
            agenda.map((a) => (
              <button key={a.key} className="agenda-row" onClick={() => a.task && onOpen(a.task)}>
                <span className="num muted">{a.time}</span>
                <span className="pill-bar" style={{ background: a.color }} />
                <span className="agenda-txt">
                  <strong>{a.title}</strong>
                  <em style={{ color: a.color }}>{a.sub}</em>
                </span>
              </button>
            ))
          ) : (
            <Empty>Nada com horário hoje.</Empty>
          )}
        </section>
        <section className="panel">
          <h2>Foco</h2>
          {focus.length ? (
            focus.map((x) => {
              const due = relDue(x.date);
              return (
                <div key={x.id} className="focus-row">
                  <Check on={false} color={PRIORITIES[x.priority].color} label={`Concluir ${x.title}`} onChange={() => upsert('tasks', { ...x, status: 'feito' })} />
                  <button className="focus-txt" onClick={() => onOpen(x)}>
                    <strong>{x.title}</strong>
                    <em style={{ color: due.late ? '#F0A096' : undefined }}>{due.text}</em>
                  </button>
                  <AreaChip area={x.area} />
                </div>
              );
            })
          ) : (
            <Empty>Tudo em dia. Bom trabalho!</Empty>
          )}
        </section>
      </div>
    </>
  );
}
