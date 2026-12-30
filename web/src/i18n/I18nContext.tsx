import React, { createContext, useContext, useState } from 'react';
import { Language, TRANSLATIONS } from './translations';

interface I18nContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  t: (key: string) => string;
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'es',
  setLang: () => {},
  t: (k) => k,
});

export const I18nProvider: React.FC<{
  initialLang?: Language;
  onLanguageChange?: (lang: Language) => void;
  children: React.ReactNode;
}> = ({ initialLang = 'es', onLanguageChange, children }) => {
  const [lang, setLangState] = useState<Language>(initialLang);

  const setLang = (next: Language) => {
    setLangState(next);
    localStorage.setItem('rg_lang', next);
    if (onLanguageChange) onLanguageChange(next);
  };

  // Sync if parent updates initialLang (e.g. after login)
  React.useEffect(() => {
    setLangState(initialLang);
  }, [initialLang]);

  const t = (key: string) => TRANSLATIONS[lang]?.[key] || TRANSLATIONS.es[key] || key;

  return (
    <I18nContext.Provider value={{ lang, setLang, t }}>
      {children}
    </I18nContext.Provider>
  );
};

export const useI18n = () => useContext(I18nContext);
