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
    badgeBg: 'bg-[#CBB2F9]',
    roleEs: 'Dirección · Admin Total',
    roleDe: 'Geschäftsführung · Admin',
    lang: 'de',
  },
  {
    email: 'nadine@rodriguez-group.de',
    name: 'Nadine Weber',
    initials: 'NW',
    badgeBg: 'bg-[#F8B69B]',
    roleEs: 'Administración y Facturación',
    roleDe: 'Kaufmännische Leitung',
    lang: 'de',
  },
  {
    email: 'sascha@rodriguez-group.de',
    name: 'Sascha Richter',
    initials: 'SR',
    badgeBg: 'bg-[#B3C7F9]',
    roleEs: 'Comercial Campo (DACH)',
    roleDe: 'Außendienst (DACH)',
    lang: 'de',
  },
  {
    email: 'ignacio@rodriguez-group.de',
    name: 'Ignacio Navarro',
    initials: 'IN',
    badgeBg: 'bg-[#D4F0DC]',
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
        <div>
          <div className="text-xl font-bold tracking-tight text-[#151515]">
            Rodriguez
          </div>
          <div className="text-[11px] font-medium text-[#7A766C]">
            {t('brand.subtitle')}
          </div>
        </div>

        <div className="inline-flex items-center gap-1 rounded-full border border-[#E6DFD0] bg-[#FCFBF7] p-1 text-xs shadow-xs">
          <Globe className="ml-2 h-3.5 w-3.5 text-[#66635B]" />
          <button
            type="button"
            onClick={() => setLang('es')}
            className={`rounded-full px-3 py-1 font-semibold transition-colors ${
              lang === 'es'
                ? 'bg-[#151515] text-white'
                : 'text-[#66635B] hover:text-[#151515]'
            }`}
          >
            ES
          </button>
          <button
            type="button"
            onClick={() => setLang('de')}
            className={`rounded-full px-3 py-1 font-semibold transition-colors ${
              lang === 'de'
                ? 'bg-[#151515] text-white'
                : 'text-[#66635B] hover:text-[#151515]'
            }`}
          >
            DE
          </button>
        </div>
      </div>

      {/* Login Card */}
      <div className="mx-auto my-8 w-full max-w-md rounded-[26px] border border-[#E8E2D4] bg-[#FCFBF7] p-8 shadow-[0_12px_36px_rgba(21,21,21,0.06)]">
        <div className="mb-5 flex gap-2">
          <span className="rounded-full bg-[#CBB2F9]/60 px-3 py-1 text-[11px] font-semibold text-[#3C226D]">
            Import ES
          </span>
          <span className="rounded-full bg-[#F8B69B]/60 px-3 py-1 text-[11px] font-semibold text-[#7A2F13]">
            LEH Deutschland
          </span>
          <span className="rounded-full bg-[#B3C7F9]/60 px-3 py-1 text-[11px] font-semibold text-[#1D3E84]">
            CRM
          </span>
        </div>

        <h1 className="text-xl font-bold tracking-tight text-[#151515]">
          {t('auth.title')}
        </h1>
        <p className="mt-1 text-xs text-[#66635B]">{t('auth.subtitle')}</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4 text-xs">
          <label className="block">
            <span className="font-semibold text-[#151515]">{t('auth.email')}</span>
            <div className="relative mt-1.5">
              <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A766C]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-full border border-[#E6DFD0] bg-white py-2.5 pl-10 pr-4 text-xs text-[#151515] focus:border-[#151515] focus:outline-none"
              />
            </div>
          </label>

          <label className="block">
            <span className="font-semibold text-[#151515]">{t('auth.password')}</span>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A766C]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-full border border-[#E6DFD0] bg-white py-2.5 pl-10 pr-4 text-xs text-[#151515] focus:border-[#151515] focus:outline-none"
              />
            </div>
          </label>

          {error && (
            <div className="rounded-2xl bg-[#FCE0D3] px-4 py-2.5 text-xs font-medium text-[#8A2C12]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#151515] py-3 text-xs font-semibold text-white transition-transform hover:bg-[#2A2A2A] active:scale-[0.99] disabled:opacity-50"
          >
            {loading ? t('auth.signing_in') : t('auth.submit')}
          </button>
        </form>

        {/* Quick-fill team accounts */}
        <div className="mt-6 border-t border-[#ECE6D9] pt-5">
          <div className="mb-2.5 text-[11px] font-semibold text-[#7A766C]">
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
                className="flex w-full items-center justify-between rounded-2xl border border-[#ECE6D9] bg-white px-3.5 py-2.5 text-left text-xs transition-all hover:border-[#151515]/30 hover:shadow-xs"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-[#151515] ${acc.badgeBg}`}
                  >
                    {acc.initials}
                  </div>
                  <div>
                    <div className="font-semibold text-[#151515]">{acc.name}</div>
                    <div className="text-[11px] text-[#7A766C]">
                      {lang === 'de' ? acc.roleDe : acc.roleEs}
                    </div>
                  </div>
                </div>
                <span className="rounded-full bg-[#F5EFE0] px-2.5 py-0.5 font-mono-data text-[10px] font-semibold uppercase text-[#151515]">
                  {acc.lang}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="text-center text-[11px] font-medium text-[#7A766C]">
        rodriguez-group.nodemio.com · Düsseldorf / Madrid
      </div>
    </div>
  );
};
