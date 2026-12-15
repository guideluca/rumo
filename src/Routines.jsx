import { useEffect, useState } from 'react';
import { AREAS, AREA_LIST, PRIORITIES, todayISO, fmtShort, monthOffset, daysInMonth } from './lib.js';
import { useStore, upsert, remove, ensureRoutineTasks, isConnected, getState, inScope } from './store.js';
import { Icon, Toggle, Field, Modal, AreaChip, PrioDot, Empty } from './ui.jsx';

const BLUE = '#8FB3C6';

const nextDate = (r, t = todayISO()) => {
  for (const off of [0, 1, 2]) {
    const ym = monthOffset(t, off);
    const d = `${ym}-${String(Math.min(Number(r.day) || 1, daysInMonth(ym))).padStart(2, '0')}`;
    if (d >= t) return d;
  }
  return '';
};

async function saveRoutine(r) {
  const saved = await upsert('routines', r);
  if (!isConnected()) {
    // atualiza as tarefas do mês que ainda não foram feitas
    const t = todayISO();
    for (const task of getState().tasks.filter((x) => x.routineId === saved.id && x.status !== 'feito' && x.date >= t)) {
      const ym = task.date.slice(0, 7);
      const date = `${ym}-${String(Math.min(Number(saved.day) || 1, daysInMonth(ym))).padStart(2, '0')}`;
      await upsert('tasks', { ...task, title: saved.title, area: saved.area, priority: saved.priority, notes: saved.notes, date });
    }
    ensureRoutineTasks();
  }
}

function RoutineModal({ routine, onClose }) {
  const [r, setR] = useState({ title: '', area: 'Finanças', priority: 'media', day: 5, notes: '', active: true, ...routine });
  const up = (k, v) => setR((x) => ({ ...x, [k]: v }));
  const isNew = !routine.id;
  const save = () => {
    if (!r.title.trim()) return;
    onClose();
    saveRoutine({ ...r, title: r.title.trim(), day: Math.min(31, Math.max(1, Number(r.day) || 1)) });
  };
  return (
    <Modal
      title={isNew ? 'Nova rotina mensal' : 'Editar rotina'}
      onClose={onClose}
      footer={
        <>
          {!isNew && <button className="btn ghost danger" onClick={() => { onClose(); remove('routines', r.id); }}><Icon d="trash" size={16} />Apagar</button>}
          <span style={{ flex: 1 }} />
          <button className="btn ghost" onClick={onClose}>Cancelar</button>
          <button className="btn primary" onClick={save} disabled={!r.title.trim()}>Salvar</button>
        </>
      }
    >
      <input className="title-input" autoFocus placeholder="O que se repete todo mês?" value={r.title} onChange={(e) => up('title', e.target.value)} />
      <div className="pick-row">
        {AREA_LIST.map((a) => (
          <button key={a} type="button" className="pick" style={r.area === a ? { borderColor: AREAS[a], color: '#fff' } : undefined} onClick={() => up('area', a)}>
            <span className="sq" style={{ background: AREAS[a] }} />{a}
          </button>
        ))}
      </div>
      <div className="grid2">
        <Field label="Todo dia">
          <input type="number" min="1" max="31" value={r.day} onChange={(e) => up('day', e.target.value)} />
        </Field>
        <Field label="Prioridade">
          <div className="seg">
            {Object.entries(PRIORITIES).map(([k, p]) => (
              <button key={k} type="button" className={r.priority === k ? 'on' : ''} onClick={() => up('priority', k)}>
                <span className="dot" style={{ background: p.color }} />{p.label}
              </button>
            ))}
          </div>
        </Field>
      </div>
      <Field label="Notas (vão para a tarefa de cada mês)">
        <textarea rows={3} value={r.notes} onChange={(e) => up('notes', e.target.value)} placeholder="Ex.: anexar a fatura do mês" />
      </Field>
      <p className="hint">Em meses mais curtos, o dia 31 vira o último dia do mês. A tarefa aparece no quadro uns 10 dias antes.</p>
    </Modal>
  );
}

export default function Routines() {
  const s = useStore();
  const [editing, setEditing] = useState(null);
  useEffect(() => { ensureRoutineTasks(); }, []);
  const t = todayISO();
  const list = [...(s.routines || [])].filter((r) => inScope(r, s.scope)).sort((a, b) => Number(a.day) - Number(b.day));
  const thisMonth = s.tasks.filter((x) => x.source === 'rotina' && inScope(x, s.scope) && x.date.slice(0, 7) === t.slice(0, 7));
  const done = thisMonth.filter((x) => x.status === 'feito').length;

  return (
    <>
      <header className="page-head">
        <div>
          <span className="eyebrow" style={{ color: BLUE }}><span className="dot" style={{ background: BLUE }} />Rotinas</span>
          <h1>Todo mês, sem esquecer</h1>
        </div>
        <button className="btn primary" onClick={() => setEditing({})}><Icon d="plus" size={16} width={1.8} />Nova rotina</button>
      </header>

      <div className="stats">
        <div className="stat"><div><span className="stat-label">Rotinas ativas</span><strong className="num">{list.filter((r) => r.active).length}</strong><span className="stat-note">viram tarefa todo mês</span></div></div>
        <div className="stat"><div><span className="stat-label">Feitas este mês</span><strong className="num">{done}/{thisMonth.length}</strong><span className="stat-note">{thisMonth.length - done ? `${thisMonth.length - done} pendente(s)` : 'tudo em dia'}</span></div></div>
      </div>

      <section className="panel">
        <div className="row-between"><h2>Rotinas mensais</h2><span className="small muted">Cada uma vira tarefa, evento no Google Agenda e lembrete</span></div>
        {!list.length && <Empty>Nenhuma rotina. Crie a primeira.</Empty>}
        {list.map((r) => {
          const next = nextDate(r, t);
          const task = s.tasks.find((x) => x.routineId === r.id && x.date === next);
          return (
            <div key={r.id} className={'row-card' + (r.active ? '' : ' faded')}>
              <div className="day-badge"><span>dia</span><strong>{r.day}</strong></div>
              <button className="grow plain" onClick={() => setEditing(r)}>
                <strong>{r.title}</strong>
                <span className="small muted">
                  {r.active ? `Próxima: ${fmtShort(next)}${task && task.status === 'feito' ? ' · feita ✓' : ''}` : 'Pausada'}
                  {r.notes ? ` · ${r.notes}` : ''}
                </span>
              </button>
              <AreaChip area={r.area} />
              <PrioDot priority={r.priority} />
              <Toggle on={r.active} label={`Ativar ${r.title}`} onChange={(v) => saveRoutine({ ...r, active: v })} />
            </div>
          );
        })}
      </section>

      {editing && <RoutineModal routine={editing} onClose={() => setEditing(null)} />}
    </>
  );
}
