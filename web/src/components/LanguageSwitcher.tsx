import { useTranslation } from 'react-i18next';
import i18n from '../i18n/config.js';

export function LanguageSwitcher() {
  const { t } = useTranslation();
  const current = i18n.language?.startsWith('de') ? 'de' : 'en';

  function switchTo(lang: string) {
    i18n.changeLanguage(lang);
    localStorage.setItem('retroboard-lang', lang);
  }

  return (
    <div
      data-testid="language-switcher"
      role="group"
      aria-label={t('language.switcher')}
      style={{ display: 'flex', gap: '0.25rem', alignItems: 'center' }}
    >
      <button
        type="button"
        aria-pressed={current === 'de'}
        aria-label="Deutsch"
        onClick={() => switchTo('de')}
        style={{ fontWeight: current === 'de' ? 'bold' : 'normal' }}
      >
        {t('language.de')}
      </button>
      <span aria-hidden="true">|</span>
      <button
        type="button"
        aria-pressed={current === 'en'}
        aria-label="English"
        onClick={() => switchTo('en')}
        style={{ fontWeight: current === 'en' ? 'bold' : 'normal' }}
      >
        {t('language.en')}
      </button>
    </div>
  );
}
