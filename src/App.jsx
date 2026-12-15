import { useEffect, useState, useCallback } from 'react';
import { useStore, load, isConnected, ensureRoutineTasks, inScope, setScope, flushPending, toast } from './store.js';
import { Icon, ScopeSwitch } from './ui.jsx';
import Planner from './Planner.jsx';
import Today from './Today.jsx';
import Trips from './Trips.jsx';
import Health from './Health.jsx';
import Finance from './Finance.jsx';
import Integrations from './Integrations.jsx';
import Routines from './Routines.jsx';
import Help from './Help.jsx';
import Onboarding from './Onboarding.jsx';
import TaskModal from './TaskModal.jsx';

const NAV = [
  { group: 'Geral', items: [
    { id: 'hoje', label: 'Hoje', icon: 'sun', color: '#8FB3C6' },
    { id: 'planejamento', label: 'Planejamento', icon: 'board', color: '#8FB3C6' },
    { id: 'entrada', label: 'Caixa de entrada', icon: 'inbox', color: '#8FB3C6', badge: true },
    { id: 'rotinas', label: 'Rotinas mensais', icon: 'repeat', color: '#8FB3C6' },
  ] },
  { group: 'Seções', items: [
    { id: 'viagens', label: 'Viagens', icon: 'plane', color: '#E8A3C4' },
    { id: 'saude', label: 'Saúde', icon: 'pulse', color: '#7FD1BE' },
    { id: 'financas', label: 'Finanças', icon: 'wallet', color: '#9CCB8A' },
  ] },
  { group: 'Ajustes', items: [{ id: 'integracoes', label: 'Integrações', icon: 'link', color: '#8FB3C6' }, { id: 'ajuda', label: 'Ajuda e preferências', icon: 'help', color: '#8FB3C6' }] },
];
const MOBILE = ['hoje', 'planejamento', 'add', 'viagens', 'mais'];

const getRoute = () => (location.hash.replace('#/', '') || (window.innerWidth < 760 ? 'hoje' : 'planejamento'));

export default function App() {
  const s = useStore();
  const [route, setRoute] = useState(getRoute);
  const [editing, setEditing] = useState(null);
  const [more, setMore] = useState(false);
  const [textSize, setTextSize] = useState(() => localStorage.getItem('rumo.textSize') || 'normal');
  const [tour, setTour] = useState(() => !localStorage.getItem('rumo.onboarded'));
  const changeTextSize = (v) => { localStorage.setItem('rumo.textSize', v); setTextSize(v); };
  const endTour = () => { localStorage.setItem('rumo.onboarded', '1'); setTour(false); };
  useEffect(() => {
    const online = () => flushPending();
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, []);
  useEffect(() => {
    const f = () => setRoute(getRoute());
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  useEffect(() => {
    load();
    ensureRoutineTasks();
    const onFocus = () => isConnected() && load();
    window.addEventListener('focus', onFocus);
    const iv = setInterval(onFocus, 5 * 60 * 1000);
    return () => { window.removeEventListener('focus', onFocus); clearInterval(iv); };
  }, []);
  useEffect(() => {
    const k = (e) => {
      if (e.key.toLowerCase() === 'n' && !editing && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) {
        e.preventDefault();
        setEditing({});
      }
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [editing]);
  const go = (id) => { location.hash = '#/' + id; setMore(false); window.scrollTo(0, 0); };
  const open = useCallback((t) => setEditing(t), []);
  const inbox = s.tasks.filter((t) => t.status === 'entrada' && inScope(t, s.scope)).length;
  const scoped = ['hoje', 'planejamento', 'entrada', 'rotinas'].includes(route);

  let page;
  if (route === 'hoje') page = <Today onOpen={open} />;
  else if (route === 'entrada') page = <Planner onOpen={open} inboxOnly />;
  else if (route === 'viagens') page = <Trips />;
  else if (route === 'saude') page = <Health />;
  else if (route === 'financas') page = <Finance />;
  else if (route === 'integracoes') page = <Integrations />;
  else if (route === 'rotinas') page = <Routines />;
  else if (route === 'ajuda') page = <Help textSize={textSize} onTextSize={changeTextSize} onTour={() => setTour(true)} />;
  else page = <Planner onOpen={open} />;

  return (
    <div className={'app text-' + textSize}>
      <nav className="side" aria-label="Menu principal">
        <div className="brand">
          <span className="logo"><Icon d="check" color="#fff" width={1.8} /></span>
          <span>Rumo</span>
        </div>
        <ScopeSwitch value={s.scope} onChange={setScope} />
        <button className="new-btn" onClick={() => setEditing({})}>
          <span><Icon d="plus" size={16} color="#8FB3C6" width={1.8} />Nova tarefa</span>
          <kbd>N</kbd>
        </button>
        {NAV.map((g) => (
          <div key={g.group} className="nav-group">
            <span className="nav-title">{g.group}</span>
            {g.items.map((n) => (
              <a key={n.id} href={'#/' + n.id} className={'nav-item' + (route === n.id ? ' on' : '')} onClick={() => setMore(false)}>
                <Icon d={n.icon} size={17} color={route === n.id ? n.color : '#8592B5'} />
                <span>{n.label}</span>
                {n.badge && inbox > 0 && <em>{inbox}</em>}
              </a>
            ))}
          </div>
        ))}
        <div className="side-foot">
          <div className="sync">
            <strong><span className="dot" style={{ background: isConnected() ? (s.status === 'error' ? '#E8857A' : '#9CCB8A') : '#E0B565' }} />{isConnected() ? (s.status === 'error' ? 'Erro ao sincronizar' : s.status === 'loading' ? 'Sincronizando…' : 'Tudo sincronizado') : 'Modo demonstração'}</strong>
            <span>{s.pending ? `${s.pending} alteração(ões) esperando conexão` : isConnected() ? 'Google Agenda, Gmail e planilha' : 'Conecte em Integrações'}</span>
          </div>
          <div className="me"><span>GL</span><div><strong>Guilherme</strong><em>Conta pessoal</em></div></div>
        </div>
      </nav>

      <main className="main">
        {s.demo && route !== 'integracoes' && (
          <a className="demo-banner" href="#/integracoes">Você está vendo dados de exemplo. <strong>Conecte sua conta Google →</strong></a>
        )}
        {scoped && <ScopeSwitch value={s.scope} onChange={setScope} className="mobile-only" />}
        <div className="page" key={route + s.scope}>{page}</div>
      </main>

      <nav className="bottom" aria-label="Menu">
        {MOBILE.map((id) => {
          if (id === 'add') return <button key={id} className="fab" aria-label="Nova tarefa" onClick={() => setEditing({})}><Icon d="plus" color="#fff" width={1.8} /></button>;
          if (id === 'mais') return <button key={id} className={more ? 'on' : ''} onClick={() => setMore(!more)}><Icon d="menu" size={21} />Mais</button>;
          const n = NAV.flatMap((g) => g.items).find((x) => x.id === id);
          return <a key={id} href={'#/' + id} className={route === id ? 'on' : ''}><Icon d={n.icon} size={21} />{n.id === 'planejamento' ? 'Quadro' : n.label}</a>;
        })}
      </nav>
      {more && (
        <div className="more-sheet" onClick={() => setMore(false)}>
          <div onClick={(e) => e.stopPropagation()}>
            {['entrada', 'rotinas', 'saude', 'financas', 'integracoes', 'ajuda'].map((id) => {
              const n = NAV.flatMap((g) => g.items).find((x) => x.id === id);
              return <button key={id} onClick={() => go(id)}><Icon d={n.icon} color={n.color} />{n.label}{n.badge && inbox > 0 ? ` (${inbox})` : ''}</button>;
            })}
          </div>
        </div>
      )}

      {editing && <TaskModal task={s.scope === 'trabalho' && !editing.id && !editing.area ? { ...editing, area: 'Trabalho' } : editing} onClose={() => setEditing(null)} />}
      {s.toast && (
        <div className="toast" role="status">
          <span>{s.toast}</span>
          {s.toastAction && <button onClick={() => { const a = s.toastAction; a.run(); toast('Desfeito'); }}>{s.toastAction.label}</button>}
        </div>
      )}
      {tour && <Onboarding onClose={endTour} onConnect={() => { endTour(); go('integracoes'); }} />}
    </div>
  );
}
