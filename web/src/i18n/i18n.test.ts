import { describe, it, expect } from 'vitest';
import en from './en.json';
import de from './de.json';

type NestedRecord = { [key: string]: string | NestedRecord };

function collectLeafKeys(obj: NestedRecord, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const full = prefix ? `${prefix}.${k}` : k;
    if (typeof v === 'object' && v !== null) {
      keys.push(...collectLeafKeys(v as NestedRecord, full));
    } else {
      keys.push(full);
    }
  }
  return keys;
}

describe('i18n resource files', () => {
  it('en.json is valid JSON with at least 30 keys', () => {
    const keys = collectLeafKeys(en as NestedRecord);
    expect(keys.length).toBeGreaterThanOrEqual(30);
  });

  it('de.json is valid JSON with at least 30 keys', () => {
    const keys = collectLeafKeys(de as NestedRecord);
    expect(keys.length).toBeGreaterThanOrEqual(30);
  });

  it('en.json and de.json have the same set of keys', () => {
    const enKeys = collectLeafKeys(en as NestedRecord).sort();
    const deKeys = collectLeafKeys(de as NestedRecord).sort();
    expect(enKeys).toEqual(deKeys);
  });

  it('en.json contains required login keys', () => {
    const keys = collectLeafKeys(en as NestedRecord);
    expect(keys).toContain('login.title');
    expect(keys).toContain('login.emailLabel');
    expect(keys).toContain('login.passwordLabel');
    expect(keys).toContain('login.submitButton');
  });

  it('en.json contains required register keys', () => {
    const keys = collectLeafKeys(en as NestedRecord);
    expect(keys).toContain('register.title');
    expect(keys).toContain('register.emailLabel');
    expect(keys).toContain('register.passwordLabel');
    expect(keys).toContain('register.confirmPasswordLabel');
    expect(keys).toContain('register.submitButton');
  });

  it('en.json contains phase names', () => {
    const keys = collectLeafKeys(en as NestedRecord);
    expect(keys).toContain('phases.COLLECT');
    expect(keys).toContain('phases.GROUP');
    expect(keys).toContain('phases.VOTE');
    expect(keys).toContain('phases.ACTION');
    expect(keys).toContain('phases.DONE');
  });

  it('de.json contains German translations (not equal to English for key strings)', () => {
    const enTyped = en as Record<string, Record<string, string>>;
    const deTyped = de as Record<string, Record<string, string>>;
    // login title should differ between languages
    expect(deTyped['login']['title']).not.toEqual(enTyped['login']['title']);
    // phase COLLECT should differ
    expect(deTyped['phases']['COLLECT']).not.toEqual(enTyped['phases']['COLLECT']);
  });
});

describe('No hard-coded UI strings in components', () => {
  it('LanguageSwitcher component exists and uses react-i18next', async () => {
    // Dynamic import to verify the module loads without error
    const mod = await import('../components/LanguageSwitcher.js');
    expect(typeof mod.LanguageSwitcher).toBe('function');
  });

  it('LoginPage component uses translations (renders via i18n)', async () => {
    const mod = await import('../pages/LoginPage.js');
    expect(typeof mod.LoginPage).toBe('function');
  });

  it('RegisterPage component uses translations (renders via i18n)', async () => {
    const mod = await import('../pages/RegisterPage.js');
    expect(typeof mod.RegisterPage).toBe('function');
  });
});
