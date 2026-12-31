import React, { useState } from 'react';
import { Lock, Mail, Globe } from 'lucide-react';
import { AuthUser, Language } from '../types';
import { api, setAuthToken } from '../api/client';
import { useI18n } from '../i18n/I18nContext';

interface LoginViewProps {
  onSuccess: (user: AuthUser) => void;
}

const TEAM_ACCOUNTS: Array<{
  email: string;
  name: string;
  initials: string;
  badgeBg: string;
  roleEs: string;
  roleDe: string;
  lang: Language;
}> = [
  {
    email: 'manuel@rodriguez-group.de',
    name: 'Manuel Rodríguez',
    initials: 'MR',
    badgeBg: 'bg-[#DFF4EA] text-[#1E6B48]',
    roleEs: 'Dirección · Admin Total',
    roleDe: 'Geschäftsführung · Admin',
    lang: 'de',
  },
  {
    email: 'nadine@rodriguez-group.de',
    name: 'Nadine Weber',
    initials: 'NW',
    badgeBg: 'bg-[#FDECE9] text-[#A83B2E]',
    roleEs: 'Administración y Facturación',
    roleDe: 'Kaufmännische Leitung',
    lang: 'de',
  },
  {
    email: 'sascha@rodriguez-group.de',
    name: 'Sascha Richter',
    initials: 'SR',
    badgeBg: 'bg-[#E3F3FB] text-[#1E5E7A]',
    roleEs: 'Comercial Campo (DACH)',
    roleDe: 'Außendienst (DACH)',
    lang: 'de',
  },
  {
    email: 'ignacio@rodriguez-group.de',
    name: 'Ignacio Navarro',
    initials: 'IN',
    badgeBg: 'bg-[#E8F7E8] text-[#226B3B]',
    roleEs: 'Comercial Campo (ES/DE)',
    roleDe: 'Außendienst (ES/DE)',
    lang: 'es',
  },
];

export const LoginView: React.FC<LoginViewProps> = ({ onSuccess }) => {
  const { lang, setLang, t } = useI18n();
  const [email, setEmail] = useState('manuel@rodriguez-group.de');
  const [password, setPassword] = useState('rodriguez2026');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await api.post<{ token: string; user: AuthUser }>('/auth/login', {
        email,
        password,
      });
      setAuthToken(res.token);
      onSuccess(res.user);
    } catch {
      setError(t('auth.error_invalid'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between px-4 py-8">
      {/* Top header */}
      <div className="mx-auto flex w-full max-w-md items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2E8E63] text-xs font-bold text-white shadow-[0_4px_12px_rgba(46,142,99,0.28)]">
            RG
          </div>
          <div>
            <div className="text-lg font-bold tracking-tight text-[#1C2E26]">
              Rodriguez
            </div>
            <div className="text-[11px] font-medium text-[#667D73]">
              {t('brand.subtitle')}
            </div>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 rounded-full border border-[#DCEEE5] bg-white p-1 text-xs shadow-[0_4px_14px_rgba(38,126,86,0.06)]">
          <Globe className="ml-2 h-3.5 w-3.5 text-[#667D73]" />
          <button
            type="button"
            onClick={() => setLang('es')}
            className={`rounded-full px-3 py-1 font-semibold transition-colors ${
              lang === 'es'
                ? 'bg-[#2E8E63] text-white'
                : 'text-[#667D73] hover:text-[#1C2E26]'
            }`}
          >
            ES
          </button>
          <button
            type="button"
            onClick={() => setLang('de')}
            className={`rounded-full px-3 py-1 font-semibold transition-colors ${
              lang === 'de'
                ? 'bg-[#2E8E63] text-white'
                : 'text-[#667D73] hover:text-[#1C2E26]'
            }`}
          >
            DE
          </button>
        </div>
      </div>

      {/* Login Card */}
      <div className="mx-auto my-8 w-full max-w-md rounded-[26px] border border-[#DCEEE5] bg-white p-8 shadow-[0_14px_40px_rgba(38,126,86,0.08)]">
        <div className="mb-5 flex gap-2">
          <span className="rounded-full bg-[#DFF4EA] px-3 py-1 text-[11px] font-semibold text-[#1E6B48]">
            Import ES
          </span>
          <span className="rounded-full bg-[#FDECE9] px-3 py-1 text-[11px] font-semibold text-[#A83B2E]">
            LEH Deutschland
          </span>
          <span className="rounded-full bg-[#E3F3FB] px-3 py-1 text-[11px] font-semibold text-[#1E5E7A]">
            CRM
          </span>
        </div>

        <h1 className="text-xl font-bold tracking-tight text-[#1C2E26]">
          {t('auth.title')}
        </h1>
        <p className="mt-1 text-xs text-[#667D73]">{t('auth.subtitle')}</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4 text-xs">
          <label className="block">
            <span className="font-semibold text-[#1C2E26]">{t('auth.email')}</span>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667D73]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#DCEEE5] bg-[#F8FDFB] py-2.5 pl-10 pr-4 text-xs text-[#1C2E26] focus:border-[#2E8E63] focus:bg-white focus:outline-none"
              />
            </div>
          </label>

          <label className="block">
            <span className="font-semibold text-[#1C2E26]">{t('auth.password')}</span>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#667D73]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-xl border border-[#DCEEE5] bg-[#F8FDFB] py-2.5 pl-10 pr-4 text-xs text-[#1C2E26] focus:border-[#2E8E63] focus:bg-white focus:outline-none"
              />
            </div>
          </label>

          {error && (
            <div className="rounded-xl bg-[#FDECE9] px-4 py-2.5 text-xs font-medium text-[#A83B2E]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[#2E8E63] py-3 text-xs font-semibold text-white shadow-[0_6px_18px_rgba(46,142,99,0.28)] transition-all hover:bg-[#247550] active:scale-[0.99] disabled:opacity-50"
          >
            {loading ? t('auth.signing_in') : t('auth.submit')}
          </button>
        </form>

        {/* Quick-fill team accounts */}
        <div className="mt-6 border-t border-[#E6F3EC] pt-5">
          <div className="mb-2.5 text-[11px] font-semibold text-[#667D73]">
            {t('auth.demo_accounts')}
          </div>
          <div className="space-y-2">
            {TEAM_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword('rodriguez2026');
                }}
                className="flex w-full items-center justify-between rounded-2xl border border-[#E6F3EC] bg-[#F8FDFB] px-3.5 py-2.5 text-left text-xs transition-all hover:border-[#2E8E63]/40 hover:bg-white hover:shadow-xs"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${acc.badgeBg}`}
                  >
                    {acc.initials}
                  </div>
                  <div>
                    <div className="font-semibold text-[#1C2E26]">{acc.name}</div>
                    <div className="text-[11px] text-[#667D73]">
                      {lang === 'de' ? acc.roleDe : acc.roleEs}
                    </div>
                  </div>
                </div>
                <span className="rounded-full bg-[#E7F6EE] px-2.5 py-0.5 font-mono-data text-[10px] font-semibold uppercase text-[#1E6B48]">
                  {acc.lang}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="text-center text-[11px] font-medium text-[#667D73]">
        rodriguez-group.nodemio.com · Düsseldorf / Madrid
      </div>
    </div>
  );
};
