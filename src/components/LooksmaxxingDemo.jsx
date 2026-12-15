import { useState } from 'react'
import {
  ArrowUpRight,
  Check,
  ChevronRight,
  CircleHelp,
  Droplets,
  Flower2,
  Leaf,
  Moon,
  Sparkles,
  Sun,
  Waves,
} from 'lucide-react'
import './LooksmaxxingDemo.css'

const routines = [
  { id: 'water', label: 'Hidratação', detail: 'Água ao longo do dia', icon: Droplets },
  { id: 'skin', label: 'Pele', detail: 'Limpeza + proteção solar', icon: Sun },
  { id: 'sleep', label: 'Sono', detail: 'Meta de 8 horas', icon: Moon },
  { id: 'movement', label: 'Movimento', detail: 'Uma pausa ativa', icon: Waves },
]

const week = [
  { day: 'S', value: 64 },
  { day: 'T', value: 82 },
  { day: 'Q', value: 52 },
  { day: 'Q', value: 90 },
  { day: 'S', value: 72 },
  { day: 'S', value: 100 },
  { day: 'D', value: 44 },
]

function RoutineChecklist({ completed, onToggle }) {
  return routines.map(({ id, label, detail, icon: Icon }) => {
    const done = completed.includes(id)
    return (
      <button className={`aero-routine-row ${done ? 'is-done' : ''}`} key={id} onClick={() => onToggle(id)} aria-pressed={done}>
        <span className="aero-routine-icon"><Icon size={17} /></span>
        <span className="aero-routine-text"><strong>{label}</strong><small>{detail}</small></span>
        <span className="aero-checkmark">{done && <Check size={14} />}</span>
      </button>
    )
  })
}

export default function LooksmaxxingDemo() {
  const [completed, setCompleted] = useState(['water', 'skin', 'movement'])
  const [activeView, setActiveView] = useState('Visão geral')
  const score = Math.round((completed.length / routines.length) * 100)

  function toggleRoutine(id) {
    setCompleted((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    )
  }

  return (
    <main className="aero-shell">
      <div className="aero-watermark" aria-hidden="true" />
      <header className="aero-topbar">
        <a className="aero-brand" href="/looksmaxxing" aria-label="Aurea, início">
          <span className="aero-brand-mark"><Flower2 size={20} /></span>
          <span>AUREA<span className="aero-brand-sub">SELF CARE SYSTEM</span></span>
        </a>
        <nav className="aero-nav" aria-label="Navegação principal">
          {['Visão geral', 'Rotina', 'Biblioteca'].map((view) => (
            <button
              key={view}
              type="button"
              className={activeView === view ? 'is-active' : ''}
              onClick={() => setActiveView(view)}
            >
              {view}
            </button>
          ))}
        </nav>
        <div className="aero-profile">
          <span className="aero-online-dot" />
          <span>Perfil demo</span>
          <span className="aero-avatar">A</span>
        </div>
      </header>

      <div className="aero-content">
        <section className="aero-welcome">
          <div>
            <p className="aero-eyebrow"><Sparkles size={14} /> LOOKSMAXXING / CUIDADO & BEM-ESTAR</p>
            <h1>Looksmaxxing<br /><em>sem pressa.</em></h1>
            <p className="aero-intro">Uma rotina leve para cuidar da aparência sem perder de vista como você se sente.</p>
          </div>
          <div className="aero-date-chip"><span className="aero-date-icon"><Sun size={17} /></span> SEGUNDA-FEIRA <strong>14 DE DEZEMBRO</strong></div>
        </section>

        {activeView === 'Biblioteca' ? (
          <section className="aero-library-view">
            <div className="aero-section-heading">
              <div><p className="aero-eyebrow">GUIA CURADO</p><h2>Pequenos hábitos, bons fundamentos.</h2></div>
              <span className="aero-counter">03 ARTIGOS</span>
            </div>
            <div className="aero-guide-grid">
              {[
                ['01', 'Proteção solar', 'Um básico diário para a saúde da pele.', Sun],
                ['02', 'Rotina de sono', 'Consistência importa mais que perfeição.', Moon],
                ['03', 'Cuidado gentil', 'Produtos simples e atenção a irritações.', Leaf],
              ].map(([number, title, copy, Icon]) => (
                <article className="aero-guide" key={number}>
                  <span className="aero-guide-number">{number}</span><Icon size={22} />
                  <h3>{title}</h3><p>{copy}</p><span className="aero-read-more">LEITURA · 3 MIN <ArrowUpRight size={14} /></span>
                </article>
              ))}
            </div>
          </section>
        ) : activeView === 'Rotina' ? (
          <section className="aero-routine-page">
            <div className="aero-routine-panel">
              <div className="aero-panel-heading">
                <div><p className="aero-eyebrow">SEU PLANO</p><h2>Hábitos que cabem no seu dia.</h2></div>
                <span className="aero-routine-progress">{completed.length}/{routines.length}</span>
              </div>
              <p className="aero-routine-page-intro">Escolha o que faz sentido hoje. Consistência é mais útil que perfeição.</p>
              <div className="aero-routine-list">
                <RoutineChecklist completed={completed} onToggle={toggleRoutine} />
              </div>
              <div className="aero-week-note"><span className="aero-note-check"><Check size={13} /></span> Seus hábitos ficam salvos apenas nesta demonstração local.</div>
            </div>
          </section>
        ) : (
          <div className="aero-dashboard">
            <section className="aero-score-panel">
              <div className="aero-score-copy">
                <p className="aero-eyebrow"><Waves size={14} /> ÍNDICE DE CONSISTÊNCIA</p>
                <h2>Seu ritmo está<br />ganhando forma.</h2>
                <p>Uma leitura da rotina marcada hoje. Não é uma nota de beleza.</p>
                <button className="aero-text-button" onClick={() => setActiveView('Rotina')}>
                  Ver rotina de hoje <ChevronRight size={16} />
                </button>
              </div>
              <div className="aero-score-ring" style={{ '--score': `${score}%` }} aria-label={`Rotina concluída em ${score}%`}>
                <div><strong>{score}</strong><span>%</span><small>HOJE</small></div>
              </div>
              <div className="aero-score-caption"><span className="aero-score-sparkle"><Sparkles size={16} /></span><span><strong>{completed.length} de {routines.length}</strong><small>hábitos concluídos</small></span></div>
            </section>

            <section className="aero-routine-panel">
              <div className="aero-panel-heading">
                <div><p className="aero-eyebrow">CHECK-IN DIÁRIO</p><h2>Ritual de hoje</h2></div>
                <button className="aero-icon-button" aria-label="Sobre a rotina demonstrativa" title="Rotina demonstrativa"><CircleHelp size={17} /></button>
              </div>
              <div className="aero-routine-list">
                <RoutineChecklist completed={completed} onToggle={toggleRoutine} />
              </div>
              <button className="aero-routine-footer" onClick={() => setActiveView('Rotina')}>ABRIR PLANO COMPLETO <ArrowUpRight size={14} /></button>
            </section>

            <section className="aero-week-panel">
              <div className="aero-panel-heading">
                <div><p className="aero-eyebrow">ÚLTIMOS 7 DIAS</p><h2>Constância, não pressa.</h2></div>
                <span className="aero-week-badge"><span /> +12% <small>vs. semana passada</small></span>
              </div>
              <div className="aero-week-chart" aria-label="Consistência semanal simulada">
                {week.map(({ day, value }, index) => (
                  <div className="aero-week-column" key={`${day}-${index}`}>
                    <span className="aero-week-bar" style={{ '--bar-height': `${value}%` }}><i /></span>
                    <small>{day}</small>
                  </div>
                ))}
              </div>
              <div className="aero-week-note"><span className="aero-note-check"><Check size={13} /></span> Seu melhor resultado veio de uma rotina simples.</div>
            </section>

            <section className="aero-tip-panel">
              <div className="aero-tip-art"><div className="aero-tip-sun" /><div className="aero-tip-leaf"><Leaf size={29} /></div><div className="aero-tip-water"><Waves size={38} /></div></div>
              <div className="aero-tip-copy"><p className="aero-eyebrow">NOTA DE CUIDADO · 01</p><h2>O básico também transforma.</h2><p>Proteção solar diária é um dos passos mais consistentes para cuidar da pele. Escolha um produto adequado para você.</p><button className="aero-text-button" onClick={() => setActiveView('Biblioteca')}>Explorar guia <ChevronRight size={16} /></button></div>
            </section>
          </div>
        )}

        <footer className="aero-footer">
          <span><span className="aero-footer-mark"><Leaf size={14} /></span> AUREA <i>·</i> CUIDADO REAL, SEM PRESSA</span>
          <span>DEMONSTRAÇÃO PÚBLICA <i>·</i> DADOS FICTÍCIOS <i>·</i> SEM LOGIN</span>
        </footer>
      </div>
    </main>
  )
}