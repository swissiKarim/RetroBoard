import { useState, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api';

interface Card {
  id: string;
  content: string;
  column: string;
  retroId: string;
}

interface Group {
  id: string;
  title: string;
  retroId: string;
  updatedAt: string;
  cardIds: string[];
}

interface GroupPhaseProps {
  retroId: string;
}

const TOAST_DURATION_MS = 3000;
const RETRY_DELAY_MS = 500;
const MAX_RETRIES = 3;

async function getCsrfToken(): Promise<string> {
  const res = await fetch(`${API_BASE}/auth/csrf-token`, { credentials: 'include' });
  const data = (await res.json()) as { csrfToken?: string };
  return data.csrfToken ?? '';
}

export function GroupPhase({ retroId }: GroupPhaseProps) {
  const { t } = useTranslation();

  const [cards, setCards] = useState<Card[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [showCreateGroup, setShowCreateGroup] = useState(false);
  const [groupTitle, setGroupTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [dragCardId, setDragCardId] = useState<string | null>(null);
  const [dragOverGroupId, setDragOverGroupId] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), TOAST_DURATION_MS);
  }, []);

  const fetchCards = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/retros/${retroId}/cards`, { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as Card[];
        setCards(data);
      }
    } catch {
      // ignore
    }
  }, [retroId]);

  const fetchGroups = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE}/retros/${retroId}/groups`, { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as Group[];
        setGroups(data);
      }
    } catch {
      // ignore
    }
  }, [retroId]);

  useEffect(() => {
    void fetchCards();
    void fetchGroups();
  }, [fetchCards, fetchGroups]);

  // SSE: listen for group_updated events
  useEffect(() => {
    const es = new EventSource(`${API_BASE}/retros/${retroId}/events`, { withCredentials: true });
    es.onmessage = (ev) => {
      try {
        const event = JSON.parse(ev.data as string) as { type: string; data: unknown };
        if (event.type === 'group_updated') {
          void fetchGroups();
        } else if (event.type === 'card_created') {
          void fetchCards();
        }
      } catch {
        // ignore
      }
    };
    es.onerror = () => { es.close(); };
    return () => { es.close(); };
  }, [retroId, fetchCards, fetchGroups]);

  async function handleCreateGroup() {
    if (!groupTitle.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const csrfToken = await getCsrfToken();
      const res = await fetch(`${API_BASE}/retros/${retroId}/groups`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken },
        credentials: 'include',
        body: JSON.stringify({ title: groupTitle.trim() }),
      });
      if (res.ok) {
        const group = (await res.json()) as Group;
        setGroups((prev) => [...prev, { ...group, cardIds: group.cardIds ?? [] }]);
        setGroupTitle('');
        setShowCreateGroup(false);
      } else {
        setError(t('group.createError'));
      }
    } catch {
      setError(t('group.createError'));
    } finally {
      setCreating(false);
    }
  }

  async function assignCardToGroup(cardId: string, groupId: string, attempt = 0): Promise<void> {
    // Fetch fresh group to get latest updatedAt
    const groupRes = await fetch(`${API_BASE}/retros/${retroId}/groups`, { credentials: 'include' });
    if (!groupRes.ok) return;
    const freshGroups = (await groupRes.json()) as Group[];
    const freshGroup = freshGroups.find((g) => g.id === groupId);
    if (!freshGroup) return;

    const newCardIds = Array.from(new Set([...freshGroup.cardIds, cardId]));
    const csrfToken = await getCsrfToken();
    const res = await fetch(`${API_BASE}/groups/${groupId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken },
      credentials: 'include',
      body: JSON.stringify({ cardIds: newCardIds, updatedAt: freshGroup.updatedAt }),
    });

    if (res.status === 409 && attempt < MAX_RETRIES) {
      // Optimistic lock conflict — retry after delay
      await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
      return assignCardToGroup(cardId, groupId, attempt + 1);
    }

    if (res.ok) {
      const updated = (await res.json()) as Group;
      if (attempt > 0) {
        showToast(t('group.conflictResolved'));
      }
      setGroups((prev) =>
        prev.map((g) => (g.id === groupId ? { ...g, cardIds: updated.cardIds, updatedAt: updated.updatedAt } : g)),
      );
      // Broadcast SSE event to other clients (server does this on PATCH)
    } else if (res.status === 409) {
      setError(t('group.conflictError'));
    }
  }

  // Drag handlers
  function handleDragStart(cardId: string) {
    setDragCardId(cardId);
  }

  function handleDragOver(e: React.DragEvent, groupId: string) {
    e.preventDefault();
    setDragOverGroupId(groupId);
  }

  function handleDragLeave() {
    setDragOverGroupId(null);
  }

  async function handleDrop(e: React.DragEvent, groupId: string) {
    e.preventDefault();
    setDragOverGroupId(null);
    if (!dragCardId) return;
    const cardId = dragCardId;
    setDragCardId(null);
    await assignCardToGroup(cardId, groupId);
  }

  function handleDragEnd() {
    setDragCardId(null);
    setDragOverGroupId(null);
  }

  // Compute ungrouped cards (not in any group)
  const groupedCardIds = new Set(groups.flatMap((g) => g.cardIds));
  const ungroupedCards = cards.filter((c) => !groupedCardIds.has(c.id));

  return (
    <section aria-labelledby="group-phase-heading">
      <h2 id="group-phase-heading">{t('phases.GROUP')}</h2>

      {error && <div role="alert" data-testid="group-error">{error}</div>}
      {toast && (
        <div role="status" data-testid="conflict-toast" aria-live="polite">
          {toast}
        </div>
      )}

      {/* Create Group button + form */}
      <div data-testid="group-controls">
        <button
          data-testid="create-group-btn"
          type="button"
          onClick={() => { setShowCreateGroup((v) => !v); setGroupTitle(''); }}
        >
          {t('group.createGroup')}
        </button>

        {showCreateGroup && (
          <div data-testid="create-group-form">
            <label htmlFor="group-title-input">{t('group.groupTitleLabel')}</label>
            <input
              id="group-title-input"
              data-testid="group-title-input"
              type="text"
              value={groupTitle}
              onChange={(e) => setGroupTitle(e.target.value)}
              placeholder={t('group.groupTitlePlaceholder')}
              onKeyDown={(e) => { if (e.key === 'Enter') void handleCreateGroup(); }}
            />
            <button
              data-testid="submit-group-btn"
              type="button"
              onClick={() => void handleCreateGroup()}
              disabled={creating || !groupTitle.trim()}
            >
              {creating ? t('group.creating') : t('group.create')}
            </button>
            <button
              data-testid="cancel-group-btn"
              type="button"
              onClick={() => { setShowCreateGroup(false); setGroupTitle(''); }}
            >
              {t('group.cancel')}
            </button>
          </div>
        )}
      </div>

      {/* Ungrouped cards panel */}
      <div data-testid="ungrouped-cards">
        <h3>{t('group.ungrouped')}</h3>
        {ungroupedCards.length === 0 ? (
          <p data-testid="no-ungrouped">{t('group.noUngrouped')}</p>
        ) : (
          <ul aria-label={t('group.ungrouped')}>
            {ungroupedCards.map((card) => (
              <li
                key={card.id}
                data-testid={`card-item-${card.id}`}
                draggable
                aria-grabbed={dragCardId === card.id}
                onDragStart={() => handleDragStart(card.id)}
                onDragEnd={handleDragEnd}
                style={{ cursor: 'grab' }}
              >
                <span
                  data-testid={`drag-handle-${card.id}`}
                  aria-label={t('group.dragHandle')}
                  role="img"
                >
                  ⠿
                </span>
                <span data-testid={`card-column-${card.id}`}>{card.column}</span>
                <span data-testid={`card-content-${card.id}`}>{card.content}</span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Groups panel */}
      <div data-testid="group-list">
        <h3>{t('group.groups')}</h3>
        {groups.length === 0 ? (
          <p data-testid="no-groups">{t('group.noGroups')}</p>
        ) : (
          groups.map((group) => {
            const groupCards = cards.filter((c) => group.cardIds.includes(c.id));
            return (
              <div
                key={group.id}
                data-testid="group-item"
                data-group-id={group.id}
                onDragOver={(e) => handleDragOver(e, group.id)}
                onDragLeave={handleDragLeave}
                onDrop={(e) => void handleDrop(e, group.id)}
                aria-dropeffect="move"
                style={{
                  border: dragOverGroupId === group.id ? '2px dashed #007bff' : '2px solid #ccc',
                  padding: '0.75rem',
                  marginBottom: '0.75rem',
                  borderRadius: '4px',
                  minHeight: '80px',
                }}
              >
                <h4 data-testid="group-title">{group.title}</h4>
                <ul aria-label={group.title}>
                  {groupCards.map((card) => (
                    <li key={card.id} data-testid={`group-card-${card.id}`}>
                      <span data-testid={`card-column-${card.id}`}>{card.column}</span>
                      <span data-testid={`card-content-${card.id}`}>{card.content}</span>
                    </li>
                  ))}
                  {groupCards.length === 0 && (
                    <li data-testid="group-empty-hint" style={{ color: '#999', fontStyle: 'italic' }}>
                      {t('group.dropHere')}
                    </li>
                  )}
                </ul>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
}
