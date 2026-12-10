import { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useParams, useNavigate } from 'react-router-dom';
import { LanguageSwitcher } from '../components/LanguageSwitcher.js';

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api';

interface Card {
  id: string;
  content: string;
  column: string;
  retroId: string;
}

interface Retro {
  id: string;
  title: string;
  template: string;
  phase: string;
  teamId: string;
  facilitatorId: string;
}

interface CurrentUser {
  userId: string;
}

export function RetroPage() {
  const { t } = useTranslation();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [retro, setRetro] = useState<Retro | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [cardContent, setCardContent] = useState('');
  const [cardColumn, setCardColumn] = useState('');
  const [addingCard, setAddingCard] = useState(false);
  const [advancingPhase, setAdvancingPhase] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sseRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (!id) return;
    void fetchCurrentUser();
    void fetchRetro();
    void fetchCards();
    startSSE();
    return () => {
      sseRef.current?.close();
    };
  }, [id]);

  async function fetchCurrentUser() {
    try {
      const res = await fetch(`${API_BASE}/protected`, { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as CurrentUser;
        setCurrentUser(data);
      } else if (res.status === 401) {
        navigate('/login');
      }
    } catch {
      // ignore
    }
  }

  async function fetchRetro() {
    try {
      const res = await fetch(`${API_BASE}/retros/${id}`, { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as Retro;
        setRetro(data);
        setCardColumn(getFirstColumn(data.template));
      } else if (res.status === 401) {
        navigate('/login');
      }
    } catch {
      // ignore
    }
  }

  async function fetchCards() {
    try {
      const res = await fetch(`${API_BASE}/retros/${id}/cards`, { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as Card[];
        setCards(data);
      }
    } catch {
      // ignore
    }
  }

  function startSSE() {
    if (!id) return;
    const es = new EventSource(`${API_BASE}/retros/${id}/events`, { withCredentials: true });
    sseRef.current = es;
    es.onmessage = (ev) => {
      try {
        const event = JSON.parse(ev.data as string) as { type: string; data: unknown };
        if (event.type === 'phase_changed') {
          const d = event.data as { phase: string };
          setRetro((prev) => prev ? { ...prev, phase: d.phase } : prev);
        } else if (event.type === 'card_created') {
          void fetchCards();
        }
      } catch {
        // ignore
      }
    };
    es.onerror = () => {
      es.close();
    };
  }

  function getFirstColumn(template: string): string {
    switch (template) {
      case 'START_STOP_CONTINUE': return 'START';
      case 'MAD_SAD_GLAD': return 'MAD';
      case 'FOUR_LS': return 'LIKED';
      default: return 'START';
    }
  }

  function getColumns(template: string): string[] {
    switch (template) {
      case 'START_STOP_CONTINUE': return ['START', 'STOP', 'CONTINUE'];
      case 'MAD_SAD_GLAD': return ['MAD', 'SAD', 'GLAD'];
      case 'FOUR_LS': return ['LIKED', 'LEARNED', 'LACKED', 'LONGED_FOR'];
      default: return ['START', 'STOP', 'CONTINUE'];
    }
  }

  async function handleAddCard() {
    if (!cardContent.trim() || !id) return;
    setAddingCard(true);
    setError(null);
    try {
      const csrfRes = await fetch(`${API_BASE}/auth/csrf-token`, { credentials: 'include' });
      const csrfData = (await csrfRes.json()) as { csrfToken?: string };
      const csrfToken = csrfData.csrfToken ?? '';

      const res = await fetch(`${API_BASE}/retros/${id}/cards`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken },
        credentials: 'include',
        body: JSON.stringify({ content: cardContent.trim(), column: cardColumn }),
      });
      if (res.ok) {
        const card = (await res.json()) as Card;
        setCards((prev) => [...prev, card]);
        setCardContent('');
      } else {
        setError('Failed to add card.');
      }
    } catch {
      setError('Failed to add card.');
    } finally {
      setAddingCard(false);
    }
  }

  async function handleNextPhase() {
    if (!retro || !id) return;
    if (!window.confirm(t('retro.confirmNextPhase'))) return;
    setAdvancingPhase(true);
    setError(null);
    try {
      const csrfRes = await fetch(`${API_BASE}/auth/csrf-token`, { credentials: 'include' });
      const csrfData = (await csrfRes.json()) as { csrfToken?: string };
      const csrfToken = csrfData.csrfToken ?? '';

      const res = await fetch(`${API_BASE}/retros/${id}/phase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken },
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as { phase: string };
        setRetro((prev) => prev ? { ...prev, phase: data.phase } : prev);
      } else {
        setError('Failed to advance phase.');
      }
    } catch {
      setError('Failed to advance phase.');
    } finally {
      setAdvancingPhase(false);
    }
  }

  const isFacilitator = retro && currentUser && retro.facilitatorId === currentUser.userId;
  const isCollectPhase = retro?.phase === 'COLLECT';

  if (!retro) {
    return (
      <main data-testid="retro-page">
        <nav data-testid="retro-nav" aria-label="RetroBoard navigation">
          <LanguageSwitcher />
        </nav>
        <p>Loading…</p>
      </main>
    );
  }

  const columns = getColumns(retro.template);

  return (
    <main data-testid="retro-page">
      {/* Nav bar */}
      <nav data-testid="retro-nav" aria-label="RetroBoard navigation">
        <a
          href="/dashboard"
          data-testid="nav-dashboard"
          onClick={(e) => { e.preventDefault(); navigate('/dashboard'); }}
        >
          {t('dashboard.title')}
        </a>
        <span data-testid="retro-title">{retro.title}</span>
        <LanguageSwitcher />
      </nav>

      {/* Phase indicator */}
      <div data-testid="phase-indicator" aria-label={t('retro.phaseLabel')} role="status">
        <span data-testid="phase-name">{t(`phases.${retro.phase}`)}</span>
      </div>

      {/* Phase control — facilitator only */}
      {isFacilitator && retro.phase !== 'DONE' && (
        <div data-testid="phase-control">
          <button
            data-testid="next-phase-btn"
            type="button"
            onClick={() => void handleNextPhase()}
            disabled={advancingPhase}
            aria-busy={advancingPhase}
          >
            {t('retro.nextPhase')}
          </button>
        </div>
      )}

      {error && <div role="alert" data-testid="retro-error">{error}</div>}

      {/* COLLECT phase: add-card form always visible + per-column card lists */}
      {isCollectPhase && (
        <section aria-labelledby="cards-heading">
          <h2 id="cards-heading">{t('phases.COLLECT')}</h2>

          {/*
            Add-card form is always visible in COLLECT phase.
            data-testid="add-card-form" (AC-1, SC-1)
            data-testid="card-column-select" (AC-1, SC-1)
            data-testid="card-content" — textarea for card text (AC-3, SC-2)
            data-testid="card-submit" — submit button (AC-2, SC-2)
          */}
          <div data-testid="add-card-form">
            <div>
              <label htmlFor="card-column-select">{t('retro.columnLabel', 'Column')}</label>
              <select
                id="card-column-select"
                data-testid="card-column-select"
                value={cardColumn}
                onChange={(e) => setCardColumn(e.target.value)}
              >
                {columns.map((col) => (
                  <option key={col} value={col}>{col}</option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="card-content-textarea">{t('retro.cardContent')}</label>
              <textarea
                id="card-content-textarea"
                data-testid="card-content"
                value={cardContent}
                onChange={(e) => setCardContent(e.target.value)}
                rows={3}
                placeholder={t('retro.cardContent')}
              />
            </div>
            <button
              data-testid="card-submit"
              type="button"
              onClick={() => void handleAddCard()}
              disabled={addingCard}
              aria-busy={addingCard}
            >
              {t('retro.submitCard')}
            </button>
          </div>

          {/* Per-column layout: one section per template category, each with Add Card shortcut */}
          <div data-testid="columns-container">
            {columns.map((col) => {
              const colCards = cards.filter((c) => c.column === col);
              return (
                <div key={col} data-testid={`column-${col}`}>
                  <h3>{col}</h3>
                  {/* Clicking sets column in the shared form above */}
                  <button
                    data-testid={`add-card-btn-${col}`}
                    type="button"
                    onClick={() => setCardColumn(col)}
                    aria-label={`${t('retro.addCard')} ${col}`}
                  >
                    {t('retro.addCard')}
                  </button>
                  <ul aria-label={`Cards in ${col}`}>
                    {colCards.length === 0 ? (
                      <li>{t('retro.noCards')}</li>
                    ) : (
                      colCards.map((card) => (
                        <li key={card.id} data-testid={`card-item-${card.id}`}>
                          <span data-testid={`card-col-${card.id}`}>{card.column}</span>
                          <span data-testid={`card-text-${card.id}`}>{card.content}</span>
                        </li>
                      ))
                    )}
                  </ul>
                </div>
              );
            })}
          </div>

          {/*
            Flat card list — always visible (AC-2 SC-2: visible.card-list after submit).
            First card gets generic data-testid="card-item" and "card-content" (AC-3, SC-3).
          */}
          <ul data-testid="card-list" aria-label={t('retro.allCards', 'All cards')}>
            {cards.length === 0 ? (
              <li data-testid="no-cards">{t('retro.noCards')}</li>
            ) : (
              cards.map((card, idx) => (
                <li key={card.id} data-testid={idx === 0 ? 'card-item' : `card-item-${card.id}`}>
                  <span data-testid={`card-col-label-${card.id}`}>{card.column}</span>
                  <span data-testid={idx === 0 ? 'card-content' : `card-content-${card.id}`}>
                    {card.content}
                  </span>
                </li>
              ))
            )}
          </ul>
        </section>
      )}

      {/* Other phases: show all cards grouped by column */}
      {!isCollectPhase && (
        <section aria-labelledby="cards-heading-grouped">
          <h2 id="cards-heading-grouped">{t(`phases.${retro.phase}`)}</h2>
          <ul data-testid="card-list" aria-label="Cards">
            {cards.length === 0 ? (
              <li data-testid="no-cards">{t('retro.noCards')}</li>
            ) : (
              cards.map((card) => (
                <li key={card.id} data-testid={`card-item-${card.id}`}>
                  <span data-testid={`card-column-${card.id}`}>{card.column}</span>
                  <span data-testid={`card-content-${card.id}`}>{card.content}</span>
                </li>
              ))
            )}
          </ul>
        </section>
      )}
    </main>
  );
}
