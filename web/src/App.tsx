import React, { useCallback, useEffect, useState } from 'react';
import { Globe, RefreshCw, Check } from 'lucide-react';
import {
  AuditLogEntry,
  AuthUser,
  Claim,
  Client,
  CommercialAgreement,
  DashboardData,
  LabelItem,
  Language,
  Lot,
  NavSection,
  Order,
  OrderInboxItem,
  PermissionDefinition,
  Product,
  ProductCategory,
  Provider,
  SalesOpportunity,
  Shipment,
} from './types';
import { api, getAuthToken, setAuthToken } from './api/client';
import { I18nProvider, useI18n } from './i18n/I18nContext';
import { LoginView } from './components/LoginView';
import { Sidebar, MobileMenuButton } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { ClientsView } from './components/ClientsView';
import { ProvidersView } from './components/ProvidersView';
import { ProductsView } from './components/ProductsView';
import { OrdersView } from './components/OrdersView';
import { OrderInboxView } from './components/OrderInboxView';
import { PipelineView } from './components/PipelineView';
import { AgreementsView } from './components/AgreementsView';
import { LabelsView } from './components/LabelsView';
import { LotsView } from './components/LotsView';
import { ShipmentsView } from './components/ShipmentsView';
import { ClaimsView } from './components/ClaimsView';
import { TeamAuditView } from './components/TeamAuditView';

const AuthenticatedShell: React.FC<{
  user: AuthUser;
  onLogout: () => void;
  langSavedToast: boolean;
}> = ({ user, onLogout, langSavedToast }) => {
  const { lang, setLang, t } = useI18n();
  const [section, setSection] = useState<NavSection>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [apiOnline, setApiOnline] = useState(true);
  const [loading, setLoading] = useState(true);

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [inboxItems, setInboxItems] = useState<OrderInboxItem[]>([]);
  const [opportunities, setOpportunities] = useState<SalesOpportunity[]>([]);
  const [agreements, setAgreements] = useState<CommercialAgreement[]>([]);
  const [labels, setLabels] = useState<LabelItem[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [users, setUsers] = useState<AuthUser[]>([]);
  const [permissionDefs, setPermissionDefs] = useState<PermissionDefinition[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [d, c, pr, p, cats, o, inb, opp, ag, lbl, l, s, cl, u, pdefs, au] = await Promise.all([
        api.get<DashboardData>('/dashboard'),
        api.get<Client[]>('/clients'),
        api.get<Provider[]>('/providers'),
        api.get<Product[]>('/products'),
        api.get<ProductCategory[]>('/categories').catch(() => []),
        api.get<Order[]>('/orders'),
        api.get<OrderInboxItem[]>('/inbox').catch(() => []),
        api.get<SalesOpportunity[]>('/opportunities').catch(() => []),
        api.get<CommercialAgreement[]>('/agreements'),
        api.get<LabelItem[]>('/labels').catch(() => []),
        api.get<Lot[]>('/lots'),
        api.get<Shipment[]>('/shipments'),
        api.get<Claim[]>('/claims'),
        api.get<AuthUser[]>('/users').catch(() => []),
        api.get<PermissionDefinition[]>('/users/permissions').catch(() => []),
        api.get<AuditLogEntry[]>('/audit').catch(() => []),
      ]);
      setDashboard(d);
      setClients(c);
      setProviders(pr);
      setProducts(p);
      setCategories(cats);
      setOrders(o);
      setInboxItems(inb);
      setOpportunities(opp);
      setAgreements(ag);
      setLabels(lbl);
      setLots(l);
      setShipments(s);
      setClaims(cl);
      setUsers(u);
      setPermissionDefs(pdefs);
      setAuditLogs(au);
      setApiOnline(true);
    } catch {
      setApiOnline(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  return (
    <div className="flex min-h-screen text-[#1C2E26]">
      <Sidebar
        active={section}
        onSelect={(s) => {
          if (s !== 'products') setProviderFilter('all');
          setSection(s);
        }}
        apiOnline={apiOnline}
        inboxPendingCount={inboxItems.filter((i) => i.status === 'pending_review').length}
        overdueOppsCount={opportunities.filter((o) => o.is_overdue).length}
        lowLabelsCount={labels.filter((l) => l.is_low_stock).length}
        alertsCount={dashboard?.lot_alerts?.length || 0}
        openClaimsCount={dashboard?.kpis?.open_claims || 0}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
        user={user}
        users={users}
        onLogout={onLogout}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-x-clip">
        <header
          className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2.5 bg-[#F4F7F6]/95 px-4 pb-3 backdrop-blur-md sm:px-5 lg:px-8"
          style={{ paddingTop: 'calc(env(safe-area-inset-top, 0px) + 0.875rem)' }}
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <MobileMenuButton onClick={() => setMobileOpen(true)} />
            <div className="min-w-0">
              <h1 className="break-words text-xl font-bold tracking-tight text-[#1C2E26] sm:text-2xl">
                {t(`section.${section}.title`)}
              </h1>
              <p className="hidden text-sm text-[#526761] md:block">{t(`section.${section}.subtitle`)}</p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {langSavedToast && (
              <span className="hidden items-center gap-1 rounded-full bg-[#DFF4EA] px-3 py-1 text-[11px] font-semibold text-[#1E6B48] sm:inline-flex">
                <Check className="h-3 w-3" />
                {t('auth.lang_saved')}
              </span>
            )}

            {/* Per-user ES / DE language selector */}
            <div
              className="inline-flex items-center gap-1 rounded-full border border-[#DCEEE5] bg-white p-1 text-xs shadow-[0_4px_14px_rgba(38,126,86,0.06)]"
              title={t('auth.language_pref')}
            >
              <Globe className="ml-2 h-3.5 w-3.5 text-[#667D73]" />
              <button
                aria-pressed={lang === 'es'}
                onClick={() => setLang('es')}
                className={`rounded-full px-2.5 py-1 font-semibold transition-colors ${
                  lang === 'es'
                    ? 'bg-[#2E8E63] text-white'
                    : 'text-[#667D73] hover:text-[#1C2E26]'
                }`}
              >
                ES
              </button>
              <button
                aria-pressed={lang === 'de'}
                onClick={() => setLang('de')}
                className={`rounded-full px-2.5 py-1 font-semibold transition-colors ${
                  lang === 'de'
                    ? 'bg-[#2E8E63] text-white'
                    : 'text-[#667D73] hover:text-[#1C2E26]'
                }`}
              >
                DE
              </button>
            </div>

            <button
              aria-label={t('action.refresh')}
              onClick={refreshAll}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCEEE5] bg-white px-3.5 py-2 text-xs font-semibold text-[#1C2E26] shadow-[0_4px_14px_rgba(38,126,86,0.06)] transition-colors hover:bg-[#F3FBF7] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-[#2E8E63] ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{t('action.refresh')}</span>
            </button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 overflow-x-clip px-4 pt-2 pb-8 sm:px-5 lg:px-8">
          {section === 'dashboard' && (
            <DashboardView data={dashboard} onNavigate={setSection} />
          )}
          {section === 'inbox' && (
            <OrderInboxView
              items={inboxItems}
              clients={clients}
              products={products}
              onRefresh={refreshAll}
            />
          )}
          {section === 'orders' && (
            <OrdersView
              orders={orders}
              clients={clients}
              products={products}
              lots={lots}
              onRefresh={refreshAll}
            />
          )}
          {section === 'pipeline' && (
            <PipelineView
              opportunities={opportunities}
              providers={providers}
              clients={clients}
              products={products}
              users={users}
              onRefresh={refreshAll}
            />
          )}
          {section === 'agreements' && (
            <AgreementsView
              agreements={agreements}
              providers={providers}
              clients={clients}
              products={products}
              users={users}
              currentUser={user}
              onRefresh={refreshAll}
            />
          )}
          {section === 'labels' && (
            <LabelsView
              labels={labels}
              providers={providers}
              clients={clients}
              products={products}
              onRefresh={refreshAll}
            />
          )}
          {section === 'clients' && (
            <ClientsView
              clients={clients}
              products={products}
              providers={providers}
              categories={categories}
              users={users}
              currentUser={user}
              onRefresh={refreshAll}
            />
          )}
          {section === 'providers' && (
            <ProvidersView
              providers={providers}
              globalCategories={categories}
              currentUser={user}
              onRefresh={refreshAll}
              onViewProducts={(provId) => {
                setProviderFilter(provId);
                setSection('products');
              }}
            />
          )}
          {section === 'products' && (
            <ProductsView
              key={providerFilter}
              products={products}
              providers={providers}
              categories={categories}
              currentUser={user}
              initialProviderFilter={providerFilter}
              onRefresh={refreshAll}
            />
          )}
          {section === 'lots' && (
            <LotsView lots={lots} products={products} onRefresh={refreshAll} />
          )}
          {section === 'shipments' && (
            <ShipmentsView
              shipments={shipments}
              orders={orders}
              onRefresh={refreshAll}
            />
          )}
          {section === 'claims' && (
            <ClaimsView
              claims={claims}
              clients={clients}
              orders={orders}
              lots={lots}
              onRefresh={refreshAll}
            />
          )}
          {section === 'team' && (
            <TeamAuditView
              users={users}
              permissionDefs={permissionDefs}
              auditLogs={auditLogs}
              currentUser={user}
              onRefresh={refreshAll}
            />
          )}
        </main>
      </div>
    </div>
  );
};

export default function App() {
  const savedLang = (localStorage.getItem('rg_lang') as Language) || 'es';
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeLang, setActiveLang] = useState<Language>(
    savedLang === 'de' ? 'de' : 'es',
  );
  const [langSavedToast, setLangSavedToast] = useState(false);

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    api
      .get<{ user: AuthUser }>('/auth/me')
      .then((res) => {
        setUser(res.user);
        setActiveLang(res.user.preferred_language);
      })
      .catch(() => {
        setAuthToken(null);
      })
      .finally(() => setCheckingAuth(false));
  }, []);

  const handleLanguageChange = async (next: Language) => {
    setActiveLang(next);
    if (user) {
      setUser({ ...user, preferred_language: next });
      try {
        await api.patch('/auth/me/language', { preferred_language: next });
        setLangSavedToast(true);
        setTimeout(() => setLangSavedToast(false), 2400);
      } catch {
        // ignore offline toast
      }
    }
  };

  const handleLogout = async () => {
    try {
      await api.post('/auth/logout', {});
    } catch {
      // ignore
    }
    setAuthToken(null);
    setUser(null);
  };

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#EAF7F1] text-xs font-medium text-[#667D73]">
        Rodriguez Group GmbH...
      </div>
    );
  }

  return (
    <I18nProvider initialLang={activeLang} onLanguageChange={handleLanguageChange}>
      {!user ? (
        <LoginView
          onSuccess={(loggedInUser) => {
            setUser(loggedInUser);
            setActiveLang(loggedInUser.preferred_language);
          }}
        />
      ) : (
        <AuthenticatedShell
          user={user}
          onLogout={handleLogout}
          langSavedToast={langSavedToast}
        />
      )}
    </I18nProvider>
  );
}
