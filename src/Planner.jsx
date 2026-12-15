import { useEffect, useMemo, useState } from 'react';
import { AREAS, AREA_LIST, COLUMNS, PRIORITIES, SOURCES, rgba, parseQuick, todayISO, addDays, startOfWeek, wdShort, dayNum, fmtShort, relDue, timeToMin, fmtLong, greeting } from './lib.js';
import { useStore, upsert, loadEvents, isConnected, inScope, getState } from './store.js';
import { Icon, AreaChip, PrioDot, Empty } from './ui.jsx';
import Calendar from './Calendar.jsx';

export function QuickAdd({ onOpen }) {
  const [text, setText] = useState('');
  const p = useMemo(() => (text.trim() ? parseQuick(text) : null), [text]);
  const add = async () => {
    if (!p || !p.title) return;
    setText('');
    await upsert('tasks', {
      title: p.title, area: p.area || (getState().scope === 'trabalho' ? 'Trabalho' : 'Pessoal'), priority: p.priority || 'media', status: 'entrada',
      date: p.date, start: p.start, end: p.end, notes: '', source: 'manual', subtasks: [],
    });
  };
  return (
    <section className="quick">
      <div className="quick-row">
        <span className="quick-ico"><Icon d="plus" color="#8FB3C6" width={1.8} /></span>
        <input
          aria-label="Adicionar tarefa"
          placeholder="Ex.: Pagar aluguel sexta 18h #finanças !alta"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="btn ghost sm hide-sm" onClick={() => onOpen({})}>Detalhes</button>
        <button className="btn primary" onClick={add} disabled={!p || !p.title}>Adicionar</button>
      </div>
      <div className="quick-parse">
        {p ? (
          <>
            <span className="muted">Entendi:</span>
            <span className="tag strong">{p.title || '…'}</span>
            <span className="tag" style={{ borderColor: rgba(AREAS[p.area || 'Pessoal'], 0.45), color: AREAS[p.area || 'Pessoal'] }}>{p.area || 'Pessoal'}</span>
            <span className="tag"><span className="dot" style={{ background: PRIORITIES[p.priority || 'media'].color }} />{PRIORITIES[p.priority || 'media'].label}</span>
            {p.date && <span className="tag">{fmtShort(p.date)}{p.start ? ` · ${p.start}` : ''}</span>}
            {p.date && p.start && <span className="tag">→ Google Agenda</span>}
          </>
        ) : (
          <span className="muted">Use #área, !prioridade, dia (hoje, amanhã, sexta, 18/12) e horário (18h, 9h30–10h).</span>
        )}
      </div>
    </section>
  );
}

function Stats({ tasks, events }) {
  const t = todayISO();
  const open = tasks.filter((x) => x.status !== 'feito');
  const today = tasks.filter((x) => x.date === t);
  const late = open.filter((x) => x.date && x.date < t);
  const high = open.filter((x) => x.priority === 'alta');
  const w0 = startOfWeek(t);
  const weekItems = events.filter((e) => e.date >= w0 && e.date <= addDays(w0, 6)).length + tasks.filter((x) => x.date >= w0 && x.date <= addDays(w0, 6) && x.start).length;
  const items = [
    { label: 'Para hoje', value: today.length, note: `${today.filter((x) => x.status === 'feito').length} já concluídas`, nc: '#9CCB8A', c: '#8FB3C6', d: 'sun' },
    { label: 'Atrasadas', value: late.length, note: late[0] ? late[0].title : 'Nada atrasado', nc: late.length ? '#F0A096' : '#9AA8C7', c: '#E8857A', d: 'alert' },
    { label: 'Prioridade alta', value: high.length, note: 'em aberto', nc: '#9AA8C7', c: '#E0B565', d: 'flag' },
    { label: 'Na agenda esta semana', value: weekItems, note: isConnected() ? 'sincronizado com Google' : 'modo demonstração', nc: '#9AA8C7', c: '#7FD1BE', d: 'cal' },
  ];
  return (
    <div className="stats">
      {items.map((s) => (
        <div key={s.label} className="stat">
          <div>
            <span className="stat-label">{s.label}</span>
            <strong className="num">{s.value}</strong>
            <span className="stat-note" style={{ color: s.nc }}>{s.note}</span>
          </div>
          <span className="stat-ico" style={{ background: rgba(s.c, 0.14) }}><Icon d={s.d} color={s.c} size={20} /></span>
        </div>
      ))}
    </div>
  );
}

export function TaskCard({ task, onOpen, compact }) {
  const due = relDue(task.date);
  const done = task.status === 'feito';
  const subDone = (task.subtasks || []).filter((s) => s.done).length;
  const subTotal = (task.subtasks || []).length;
  const src = SOURCES[task.source] || SOURCES.manual;
  return (
    <article
      className={'card' + (done ? ' done' : '')}
      draggable={!compact}
      onDragStart={(e) => e.dataTransfer.setData('text/plain', task.id)}
      onClick={() => onOpen(task)}
      tabIndex={0}
      onKeyDown={(e) => e.key === 'Enter' && onOpen(task)}
    >
      <div className="card-top">
        <AreaChip area={task.area} />
        <PrioDot priority={task.priority} />
      </div>
      <span className="card-title">{task.title}</span>
      {subTotal > 0 && (
        <div className="subbar">
          <span className="bar"><span style={{ width: `${(subDone / subTotal) * 100}%`, background: AREAS[task.area] }} /></span>
          <span className="num">{subDone}/{subTotal}</span>
        </div>
      )}
      <div className="card-foot">
        <span style={{ color: due.late && !done ? '#F0A096' : undefined }}>
          <Icon d="cal" size={13} />
          {due.text}
          {task.start ? ` · ${task.start}` : ''}
        </span>
        <span className="muted2"><Icon d={src.d} size={13} />{src.label}</span>
      </div>
    </article>
  );
}

function Board({ tasks, onOpen }) {
  const [over, setOver] = useState(null);
  const move = (id, status) => {
    const t = tasks.find((x) => x.id === id);
    if (t && t.status !== status) upsert('tasks', { ...t, status });
  };
  const order = (a, b) => (a.date || '9999') .localeCompare(b.date || '9999') || Object.keys(PRIORITIES).indexOf(a.priority) - Object.keys(PRIORITIES).indexOf(b.priority);
  return (
    <div className="board-scroll">
      <div className="board">
        {COLUMNS.map((col) => {
          const cards = tasks.filter((t) => t.status === col.id).sort(order);
          return (
            <section
              key={col.id}
              className={'col' + (over === col.id ? ' over' : '')}
              onDragOver={(e) => { e.preventDefault(); setOver(col.id); }}
              onDragLeave={() => setOver(null)}
              onDrop={(e) => { e.preventDefault(); setOver(null); move(e.dataTransfer.getData('text/plain'), col.id); }}
            >
              <div className="col-head">
                <span><span className="dot" style={{ background: col.color }} />{col.title}<em>{cards.length}</em></span>
                <button className="icon-btn sm" aria-label={`Adicionar em ${col.title}`} onClick={() => onOpen({ status: col.id })}>
                  <Icon d="plus" size={15} width={1.8} />
                </button>
              </div>
              {cards.map((t) => <TaskCard key={t.id} task={t} onOpen={onOpen} />)}
              {!cards.length && <Empty>Arraste um card para cá</Empty>}
            </section>
          );
        })}
      </div>
    </div>
  );
}


export default function Planner({ onOpen, inboxOnly }) {
  const s = useStore();
  const [tab, setTabState] = useState(() => localStorage.getItem('rumo.tab') || 'board');
  const setTab = (v) => { localStorage.setItem('rumo.tab', v); setTabState(v); };
  const [filter, setFilter] = useState('Todas');
  const [q, setQ] = useState('');
  const norm = (x) => (x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const scopedTasks = s.tasks.filter((t) => inScope(t, s.scope));
  const events = s.scope === 'trabalho' ? [] : s.events;
  const areas = AREA_LIST.filter((a) => inScope({ area: a }, s.scope));
  const tasks = scopedTasks.filter((t) => (filter === 'Todas' || t.area === filter) && (!inboxOnly || t.status === 'entrada') && (!q || norm(t.title + ' ' + t.notes).includes(norm(q))));
  const title = inboxOnly ? 'Caixa de entrada' : s.scope === 'trabalho' ? 'Trabalho' : s.scope === 'pessoal' ? 'Vida pessoal' : `${greeting()}, Guilherme`;
  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow-text">{fmtLong(todayISO())}</span>
          <h1>{title}</h1>
        </div>
      </header>
      <QuickAdd onOpen={onOpen} />
      {!inboxOnly && <Stats tasks={scopedTasks} events={events} />}
      <div className="toolbar">
        {!inboxOnly && (
          <div className="tabs">
            <button className={tab === 'board' ? 'on' : ''} onClick={() => setTab('board')}>Quadro</button>
            <button className={tab === 'week' ? 'on' : ''} onClick={() => setTab('week')}>Calendário</button>
          </div>
        )}
        <label className="search">
          <Icon d="search" size={15} />
          <input type="search" placeholder="Buscar" aria-label="Buscar tarefas" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <div className="filters">
          {areas.length > 1 && ['Todas', ...areas].map((a) => (
            <button key={a} className={'filter' + (filter === a ? ' on' : '')} onClick={() => setFilter(a)}>
              <span className="sq" style={{ background: a === 'Todas' ? '#C3CDE6' : AREAS[a] }} />
              {a}
            </button>
          ))}
        </div>
      </div>
      {inboxOnly ? (
        <div className="list">
          {tasks.length ? tasks.map((t) => <TaskCard key={t.id} task={t} onOpen={onOpen} compact />) : <Empty>{q ? `Nada encontrado para “${q}”.` : 'Nada na entrada. Marque um e-mail com o marcador “Rumo” no Gmail para ele aparecer aqui.'}</Empty>}
        </div>
      ) : tab === 'board' ? (
        <Board tasks={tasks} onOpen={onOpen} />
      ) : (
        <Calendar tasks={tasks} events={events} onOpen={onOpen} onNew={onOpen} />
      )}
    </>
  );
}
