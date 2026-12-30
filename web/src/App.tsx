import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import {
  Claim,
  Client,
  DashboardData,
  Lot,
  NavSection,
  Order,
  Product,
  Provider,
  Shipment,
} from './types';
import { api } from './api/client';
import { Sidebar, MobileMenuButton } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { ClientsView } from './components/ClientsView';
import { ProvidersView } from './components/ProvidersView';
import { ProductsView } from './components/ProductsView';
import { OrdersView } from './components/OrdersView';
import { LotsView } from './components/LotsView';
import { ShipmentsView } from './components/ShipmentsView';
import { ClaimsView } from './components/ClaimsView';

const SECTION_META: Record<NavSection, { title: string; subtitle: string }> = {
  dashboard: {
    title: 'Operations & Margin Overview',
    subtitle: 'Rodriguez Group GmbH · Iberian Food Import & German Retail Distribution',
  },
  orders: {
    title: 'Supermarket Orders & EDI',
    subtitle: 'Manage German retail POs, WKZ rebates, Fixtermin slots, and export docs',
  },
  clients: {
    title: 'Clients & Retail Chains Lifecycle',
    subtitle: 'EDEKA, REWE, ALDI, Kaufland, METRO & specialty foodservice accounts',
  },
  providers: {
    title: 'Spanish Food Providers',
    subtitle: 'Certified Iberian producers, D.O.P. partners, IFS Food audits & MOQs',
  },
  products: {
    title: 'Product Catalog & Landed Cost',
    subtitle: 'SKUs by Spanish provider with GTIN-13, palletization, and wholesale margins',
  },
  lots: {
    title: 'Lots, FEFO Inventory & Mock Recall',
    subtitle: 'EU Reg. 178/2002 traceability and 75% MHD supermarket shelf-life compliance',
  },
  shipments: {
    title: 'Spain → Germany Cold-Chain Freight',
    subtitle: 'Reefer & ambient transport tracking, CMR waybills, and temperature telemetry',
  },
  claims: {
    title: 'Quality Claims & Retail Chargebacks',
    subtitle: 'Cold-chain excursions, Fixtermin fines, and Spanish supplier debit recovery',
  },
};

export default function App() {
  const [section, setSection] = useState<NavSection>('dashboard');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [providerFilter, setProviderFilter] = useState<string>('all');
  const [apiOnline, setApiOnline] = useState(true);
  const [loading, setLoading] = useState(true);

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [lots, setLots] = useState<Lot[]>([]);
  const [shipments, setShipments] = useState<Shipment[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    try {
      const [d, c, pr, p, o, l, s, cl] = await Promise.all([
        api.get<DashboardData>('/dashboard'),
        api.get<Client[]>('/clients'),
        api.get<Provider[]>('/providers'),
        api.get<Product[]>('/products'),
        api.get<Order[]>('/orders'),
        api.get<Lot[]>('/lots'),
        api.get<Shipment[]>('/shipments'),
        api.get<Claim[]>('/claims'),
      ]);
      setDashboard(d);
      setClients(c);
      setProviders(pr);
      setProducts(p);
      setOrders(o);
      setLots(l);
      setShipments(s);
      setClaims(cl);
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

  const meta = SECTION_META[section];

  return (
    <div className="flex min-h-screen bg-[#F6F5F0] text-[#18191A]">
      <Sidebar
        active={section}
        onSelect={(s) => {
          if (s !== 'products') setProviderFilter('all');
          setSection(s);
        }}
        apiOnline={apiOnline}
        alertsCount={dashboard?.lot_alerts?.length || 0}
        openClaimsCount={dashboard?.kpis?.open_claims || 0}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-[#E5E2DA] bg-white/95 px-5 py-3.5 backdrop-blur-sm lg:px-7">
          <div className="flex items-center gap-3">
            <MobileMenuButton onClick={() => setMobileOpen(true)} />
            <div>
              <h1 className="text-base font-semibold tracking-tight text-[#18191A]">
                {meta.title}
              </h1>
              <p className="text-xs text-[#5A5D62]">{meta.subtitle}</p>
            </div>
          </div>

          <button
            onClick={refreshAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-medium text-[#18191A] hover:bg-[#FAF9F6] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </header>

        {/* Main content */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-5 py-6 lg:px-7">
          {section === 'dashboard' && (
            <DashboardView data={dashboard} onNavigate={setSection} />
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
          {section === 'clients' && (
            <ClientsView clients={clients} onRefresh={refreshAll} />
          )}
          {section === 'providers' && (
            <ProvidersView
              providers={providers}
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
        </main>
      </div>
    </div>
  );
}
