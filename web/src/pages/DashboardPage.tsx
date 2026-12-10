import { useState, useEffect, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { LanguageSwitcher } from '../components/LanguageSwitcher.js';

const API_BASE = import.meta.env.VITE_API_BASE ?? '/api';

interface Team {
  id: string;
  name: string;
  ownerId: string;
  role: string;
}

interface Retro {
  id: string;
  title: string;
  template: string;
  phase: string;
  teamId: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// CreateTeamModal
// ---------------------------------------------------------------------------
interface CreateTeamModalProps {
  onClose: () => void;
  onCreated: (team: Team) => void;
}

function CreateTeamModal({ onClose, onCreated }: CreateTeamModalProps) {
  const { t } = useTranslation();
  const [name, setName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError(t('createTeamForm.errorRequired'));
      return;
    }
    setLoading(true);
    try {
      // Fetch CSRF token first
      const csrfRes = await fetch(`${API_BASE}/auth/csrf-token`, { credentials: 'include' });
      const csrfData = (await csrfRes.json()) as { csrfToken?: string };
      const csrfToken = csrfData.csrfToken ?? '';

      const res = await fetch(`${API_BASE}/teams`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken },
        credentials: 'include',
        body: JSON.stringify({ name: name.trim() }),
      });
      if (res.ok) {
        const team = (await res.json()) as Team;
        onCreated(team);
      } else {
        setError(t('createTeamForm.errorApi'));
      }
    } catch {
      setError(t('createTeamForm.errorApi'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t('createTeamForm.title')} data-testid="create-team-modal">
      <h2>{t('createTeamForm.title')}</h2>
      <form onSubmit={handleSubmit} noValidate>
        {error && <div role="alert" data-testid="create-team-error">{error}</div>}
        <div>
          <label htmlFor="team-name">{t('createTeamForm.nameLabel')}</label>
          <input
            id="team-name"
            data-testid="team-name-input"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <button data-testid="create-team-submit" type="submit" disabled={loading}>
          {loading ? t('createTeamForm.submitting') : t('createTeamForm.submit')}
        </button>
        <button data-testid="create-team-cancel" type="button" onClick={onClose}>
          {t('createTeamForm.cancel')}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// CreateRetroModal
// ---------------------------------------------------------------------------
interface CreateRetroModalProps {
  teams: Team[];
  onClose: () => void;
  onCreated: (retro: Retro) => void;
}

const TEMPLATES = ['START_STOP_CONTINUE', 'MAD_SAD_GLAD', 'FOUR_LS'] as const;

function CreateRetroModal({ teams, onClose, onCreated }: CreateRetroModalProps) {
  const { t } = useTranslation();
  const [title, setTitle] = useState('');
  const [template, setTemplate] = useState<string>(TEMPLATES[0]);
  const [teamId, setTeamId] = useState<string>(teams[0]?.id ?? '');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim() || !template || !teamId) {
      setError(t('createRetroForm.errorRequired'));
      return;
    }
    setLoading(true);
    try {
      const csrfRes = await fetch(`${API_BASE}/auth/csrf-token`, { credentials: 'include' });
      const csrfData = (await csrfRes.json()) as { csrfToken?: string };
      const csrfToken = csrfData.csrfToken ?? '';

      const res = await fetch(`${API_BASE}/retros`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken },
        credentials: 'include',
        body: JSON.stringify({ title: title.trim(), template, teamId }),
      });
      if (res.ok) {
        const retro = (await res.json()) as Retro;
        onCreated(retro);
      } else {
        setError(t('createRetroForm.errorApi'));
      }
    } catch {
      setError(t('createRetroForm.errorApi'));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div role="dialog" aria-modal="true" aria-label={t('createRetroForm.title')} data-testid="create-retro-modal">
      <h2>{t('createRetroForm.title')}</h2>
      <form onSubmit={handleSubmit} noValidate>
        {error && <div role="alert" data-testid="create-retro-error">{error}</div>}
        <div>
          <label htmlFor="retro-title">{t('createRetroForm.titleLabel')}</label>
          <input
            id="retro-title"
            data-testid="retro-title-input"
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />
        </div>
        <div>
          <label htmlFor="retro-template">{t('createRetroForm.templateLabel')}</label>
          <select
            id="retro-template"
            data-testid="retro-template-select"
            value={template}
            onChange={(e) => setTemplate(e.target.value)}
          >
            {TEMPLATES.map((tpl) => (
              <option key={tpl} value={tpl}>
                {t(`createRetroForm.tpl_${tpl}`)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="retro-team">{t('createRetroForm.teamLabel')}</label>
          <select
            id="retro-team"
            data-testid="retro-team-select"
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
          >
            {teams.map((tm) => (
              <option key={tm.id} value={tm.id}>{tm.name}</option>
            ))}
          </select>
        </div>
        <button data-testid="create-retro-submit" type="submit" disabled={loading}>
          {loading ? t('createRetroForm.submitting') : t('createRetroForm.submit')}
        </button>
        <button data-testid="create-retro-cancel" type="button" onClick={onClose}>
          {t('createRetroForm.cancel')}
        </button>
      </form>
    </div>
  );
}

// ---------------------------------------------------------------------------
// DashboardPage
// ---------------------------------------------------------------------------
export function DashboardPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [teams, setTeams] = useState<Team[]>([]);
  const [retros, setRetros] = useState<Retro[]>([]);
  const [showCreateTeam, setShowCreateTeam] = useState(false);
  const [showCreateRetro, setShowCreateRetro] = useState(false);
  const [copiedTeamId, setCopiedTeamId] = useState<string | null>(null);

  useEffect(() => {
    void fetchTeams();
    void fetchRetros();
  }, []);

  async function fetchTeams() {
    try {
      const res = await fetch(`${API_BASE}/teams`, { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as Team[];
        setTeams(data);
      } else if (res.status === 401) {
        navigate('/login');
      }
    } catch {
      // network error — ignore for now
    }
  }

  async function fetchRetros() {
    try {
      const res = await fetch(`${API_BASE}/retros`, { credentials: 'include' });
      if (res.ok) {
        const data = (await res.json()) as Retro[];
        setRetros(data);
      }
    } catch {
      // network error — ignore
    }
  }

  async function handleCopyInvite(teamId: string) {
    try {
      const csrfRes = await fetch(`${API_BASE}/auth/csrf-token`, { credentials: 'include' });
      const csrfData = (await csrfRes.json()) as { csrfToken?: string };
      const csrfToken = csrfData.csrfToken ?? '';

      const res = await fetch(`${API_BASE}/teams/${teamId}/invites`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-csrf-token': csrfToken },
        credentials: 'include',
      });
      if (res.ok) {
        const data = (await res.json()) as { token: string };
        const inviteUrl = `${window.location.origin}/invites/${data.token}/accept`;
        await navigator.clipboard.writeText(inviteUrl);
        setCopiedTeamId(teamId);
        setTimeout(() => setCopiedTeamId(null), 2000);
      }
    } catch {
      // ignore
    }
  }

  function handleTeamCreated(team: Team) {
    setTeams((prev) => [...prev, team]);
    setShowCreateTeam(false);
  }

  function handleRetroCreated(retro: Retro) {
    setRetros((prev) => [retro, ...prev]);
    setShowCreateRetro(false);
    navigate(`/retros/${retro.id}`);
  }

  return (
    <main data-testid="dashboard-page">
      <nav data-testid="retro-nav" aria-label="RetroBoard navigation">
        <span data-testid="app-title">{t('dashboard.title')}</span>
        <LanguageSwitcher />
      </nav>

      {/* Teams section */}
      <section aria-labelledby="teams-heading">
        <h2 id="teams-heading">{t('dashboard.teamsHeading')}</h2>
        <button
          data-testid="create-team-btn"
          type="button"
          onClick={() => setShowCreateTeam(true)}
        >
          {t('dashboard.createTeam')}
        </button>

        {showCreateTeam && (
          <CreateTeamModal
            onClose={() => setShowCreateTeam(false)}
            onCreated={handleTeamCreated}
          />
        )}

        <ul data-testid="team-list" aria-label={t('dashboard.teamsHeading')}>
          {teams.length === 0 ? (
            <li data-testid="no-teams">{t('dashboard.noTeams')}</li>
          ) : (
            teams.map((team) => (
              <li key={team.id} data-testid={`team-item-${team.id}`}>
                <span data-testid={`team-name-${team.id}`}>{team.name}</span>
                <button
                  type="button"
                  data-testid={`copy-invite-${team.id}`}
                  aria-label={t('dashboard.copyInvite')}
                  onClick={() => void handleCopyInvite(team.id)}
                >
                  {copiedTeamId === team.id
                    ? t('dashboard.inviteCopied')
                    : t('dashboard.copyInvite')}
                </button>
              </li>
            ))
          )}
        </ul>
      </section>

      {/* Retros section */}
      <section aria-labelledby="retros-heading">
        <h2 id="retros-heading">{t('dashboard.retrosHeading')}</h2>
        <button
          data-testid="create-retro-btn"
          type="button"
          onClick={() => setShowCreateRetro(true)}
          disabled={teams.length === 0}
        >
          {t('dashboard.createRetro')}
        </button>

        {showCreateRetro && (
          <CreateRetroModal
            teams={teams}
            onClose={() => setShowCreateRetro(false)}
            onCreated={handleRetroCreated}
          />
        )}

        <ul data-testid="retro-list" aria-label={t('dashboard.retrosHeading')}>
          {retros.length === 0 ? (
            <li data-testid="no-retros">{t('dashboard.noRetros')}</li>
          ) : (
            retros.map((retro) => (
              <li key={retro.id} data-testid={`retro-item-${retro.id}`}>
                <a
                  href={`/retros/${retro.id}`}
                  data-testid={`retro-link-${retro.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    navigate(`/retros/${retro.id}`);
                  }}
                >
                  {retro.title}
                </a>
                <span data-testid={`retro-phase-${retro.id}`}>
                  {t(`phases.${retro.phase}`)}
                </span>
              </li>
            ))
          )}
        </ul>
      </section>
    </main>
  );
}
