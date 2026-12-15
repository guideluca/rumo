import { useState } from 'react';
import { Icon } from './ui.jsx';

// Primeiro acesso: um tour curto (padrões Onboarding / Walkthrough).
// A pesquisa do app Meu PICC mostrou que quem demora mais para aprender avalia pior a usabilidade:
// por isso o essencial aparece logo, em 3 passos, e pode ser pulado.
const STEPS = [
  {
    icon: 'check',
    title: 'Tudo o que você tem para fazer, num lugar só',
    text: 'Tarefas, agenda, viagens, saúde, finanças e rotinas do mês. Use a chave Tudo · Pessoal · Trabalho para ver junto ou separado.',
  },
  {
    icon: 'plus',
    title: 'Escreva do jeito que você fala',
    text: 'Na captura rápida, digite "Pagar aluguel sexta 18h #finanças !alta". O Rumo entende a data, o horário, a área e a prioridade.',
    example: 'Pagar aluguel sexta 18h #finanças !alta',
  },
  {
    icon: 'link',
    title: 'Conecte sua conta Google',
    text: 'Com o script na sua planilha, as tarefas vão para o Google Agenda, e-mails com o marcador "Rumo" viram tarefa e você recebe avisos de prazo.',
  },
];

export default function Onboarding({ onClose, onConnect }) {
  const [i, setI] = useState(0);
  const step = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <div className="overlay">
      <div className="modal onboarding" role="dialog" aria-modal="true" aria-label="Boas-vindas ao Rumo">
        <div className="onb-body" key={i}>
          <span className="onb-icon"><Icon d={step.icon} size={26} color="#8FB3C6" /></span>
          <h2 className="onb-title">{step.title}</h2>
          <p className="onb-text">{step.text}</p>
          {step.example && <code className="onb-example">{step.example}</code>}
        </div>
        <div className="onb-foot">
          <div className="onb-dots" aria-label={`Passo ${i + 1} de ${STEPS.length}`}>
            {STEPS.map((_, j) => <span key={j} className={j === i ? 'on' : ''} />)}
          </div>
          <div className="row-gap">
            <button className="btn ghost" onClick={onClose}>{last ? 'Agora não' : 'Pular'}</button>
            {last ? (
              <button className="btn primary" onClick={onConnect}>Conectar agora</button>
            ) : (
              <button className="btn primary" onClick={() => setI(i + 1)}>Próximo</button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
