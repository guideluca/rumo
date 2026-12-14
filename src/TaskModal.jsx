import { useState } from 'react';
import { AREA_LIST, COLUMNS, PRIORITIES, AREAS, rgba, todayISO } from './lib.js';
import { upsert, remove } from './store.js';
import { Modal, Field, Icon, Check } from './ui.jsx';

export const blankTask = (patch = {}) => ({
  title: '', area: 'Pessoal', priority: 'media', status: 'afazer', date: '', start: '', end: '',
  notes: '', source: 'manual', subtasks: [], ...patch,
});

export default function TaskModal({ task, onClose }) {
  const [t, setT] = useState(() => ({ ...blankTask(), ...task, subtasks: [...(task.subtasks || [])] }));
  const [newSub, setNewSub] = useState('');
  const up = (k, v) => setT((x) => ({ ...x, [k]: v }));
  const isNew = !task.id;

  const save = async () => {
    if (!t.title.trim()) return;
    const item = { ...t, title: t.title.trim() };
    if (item.start && !item.date) item.date = todayISO();
    onClose();
    await upsert('tasks', item);
  };
  const del = async () => {
    onClose();
    await remove('tasks', t.id);
  };
  const addSub = () => {
    if (!newSub.trim()) return;
    up('subtasks', [...t.subtasks, { t: newSub.trim(), done: false }]);
    setNewSub('');
  };

  return (
    <Modal
      title={isNew ? 'Nova tarefa' : 'Editar tarefa'}
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button className="btn ghost danger" onClick={del}>
              <Icon d="trash" size={16} /> Apagar
            </button>
          )}
          <span style={{ flex: 1 }} />
          <button className="btn ghost" onClick={onClose}>Cancelar</button>
          <button className="btn primary" onClick={save} disabled={!t.title.trim()}>
            Salvar
          </button>
        </>
      }
    >
      <input className="title-input" autoFocus placeholder="O que precisa ser feito?" value={t.title} onChange={(e) => up('title', e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save()} />

      <div className="pick-row">
        {AREA_LIST.map((a) => (
          <button key={a} type="button" className="pick" style={t.area === a ? { background: rgba(AREAS[a], 0.18), borderColor: AREAS[a], color: '#fff' } : undefined} onClick={() => up('area', a)}>
            <span className="sq" style={{ background: AREAS[a] }} />
            {a}
          </button>
        ))}
      </div>

      <div className="grid2">
        <Field label="Prioridade">
          <div className="seg">
            {Object.entries(PRIORITIES).map(([k, p]) => (
              <button key={k} type="button" className={t.priority === k ? 'on' : ''} onClick={() => up('priority', k)}>
                <span className="dot" style={{ background: p.color }} />
                {p.label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Coluna">
          <select value={t.status} onChange={(e) => up('status', e.target.value)}>
            {COLUMNS.map((c) => (
              <option key={c.id} value={c.id}>{c.title}</option>
            ))}
          </select>
        </Field>
      </div>

      <div className="grid3">
        <Field label="Data">
          <input type="date" value={t.date} onChange={(e) => up('date', e.target.value)} />
        </Field>
        <Field label="Início">
          <input type="time" value={t.start} onChange={(e) => up('start', e.target.value)} />
        </Field>
        <Field label="Fim">
          <input type="time" value={t.end} onChange={(e) => up('end', e.target.value)} />
        </Field>
      </div>
      {t.date && t.start && <p className="hint">Com dia e horário, a tarefa vira um evento no seu Google Agenda.</p>}

      <Field label="Subtarefas">
        <div className="subs">
          {t.subtasks.map((s, i) => (
            <div key={i} className="sub">
              <Check on={s.done} label={s.t} onChange={(v) => up('subtasks', t.subtasks.map((x, j) => (j === i ? { ...x, done: v } : x)))} />
              <span className={s.done ? 'done' : ''}>{s.t}</span>
              <button className="icon-btn sm" aria-label="Remover subtarefa" onClick={() => up('subtasks', t.subtasks.filter((_, j) => j !== i))}>
                <Icon d="x" size={14} />
              </button>
            </div>
          ))}
          <div className="sub add">
            <input placeholder="Adicionar subtarefa" value={newSub} onChange={(e) => setNewSub(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addSub()} />
            <button className="btn ghost sm" onClick={addSub}>Adicionar</button>
          </div>
        </div>
      </Field>

      <Field label="Notas">
        <textarea rows={3} value={t.notes} onChange={(e) => up('notes', e.target.value)} placeholder="Links, detalhes, endereço…" />
      </Field>
    </Modal>
  );
}
