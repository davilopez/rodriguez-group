import { Controller, Get } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller()
export class DashboardController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get('health')
  health() {
    const counts = this.dbService.db
      .prepare('SELECT (SELECT COUNT(*) FROM clients) as clients, (SELECT COUNT(*) FROM orders) as orders')
      .get();
    return {
      status: 'ok',
      service: 'rodriguez-group-crm-api',
      dbPath: this.dbService.dbPath,
      counts,
      timestamp: new Date().toISOString(),
    };
  }

  @Get('dashboard')
  getDashboard() {
    const db = this.dbService.db;

    const orderStats = db
      .prepare(`
        SELECT
          COUNT(*) as total_orders,
          SUM(CASE WHEN status NOT IN ('cancelled', 'draft') THEN total_eur ELSE 0 END) as revenue_eur,
          SUM(CASE WHEN status NOT IN ('cancelled', 'draft') AND business_model = 'direct_sale' THEN total_eur ELSE 0 END) as direct_revenue_eur,
          SUM(CASE WHEN status NOT IN ('cancelled', 'draft') AND business_model = 'commission' THEN total_eur ELSE 0 END) as brokered_volume_eur,
          SUM(CASE WHEN status NOT IN ('cancelled', 'draft') AND business_model = 'commission' THEN commission_eur ELSE 0 END) as commission_revenue_eur,
          SUM(CASE WHEN status NOT IN ('cancelled', 'draft') THEN margin_eur ELSE 0 END) as margin_eur,
          SUM(CASE WHEN status IN ('confirmed', 'picking', 'in_transit') THEN 1 ELSE 0 END) as active_orders,
          SUM(CASE WHEN status NOT IN ('cancelled') THEN total_pallets ELSE 0 END) as total_pallets
        FROM orders
      `)
      .get();

    const revenueEur = Number(orderStats?.revenue_eur || 0);
    const directRevenueEur = Number(orderStats?.direct_revenue_eur || 0);
    const brokeredVolumeEur = Number(orderStats?.brokered_volume_eur || 0);
    const commissionRevenueEur = Number(orderStats?.commission_revenue_eur || 0);
    const marginEur = Number(orderStats?.margin_eur || 0);
    const avgMarginPct = revenueEur > 0 ? +((marginEur / revenueEur) * 100).toFixed(1) : 0;

    const clientCounts = db
      .prepare(`
        SELECT
          COUNT(*) as total,
          SUM(CASE WHEN lifecycle_stage IN ('active', 'key_account') THEN 1 ELSE 0 END) as active,
          SUM(CASE WHEN lifecycle_stage IN ('lead', 'qualified', 'listing_negotiation') THEN 1 ELSE 0 END) as pipeline,
          SUM(annual_potential_eur) as annual_potential_eur
        FROM clients
      `)
      .get();

    const providerCounts = db
      .prepare(`
        SELECT
          COUNT(*) as total,
          SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active
        FROM providers
      `)
      .get();

    const productCount = db.prepare('SELECT COUNT(*) as total FROM products WHERE is_active = 1').get();

    const shipmentStats = db
      .prepare(`
        SELECT
          COUNT(*) as total,
          SUM(CASE WHEN status IN ('in_transit', 'loading_es', 'customs_check') THEN 1 ELSE 0 END) as in_transit,
          SUM(CASE WHEN temp_alert = 1 THEN 1 ELSE 0 END) as temp_alerts
        FROM shipments
      `)
      .get();

    const claimStats = db
      .prepare(`
        SELECT
          COUNT(*) as total,
          SUM(CASE WHEN status IN ('open', 'investigating') THEN 1 ELSE 0 END) as open_claims,
          SUM(CASE WHEN status IN ('open', 'investigating') THEN financial_impact_eur ELSE 0 END) as open_exposure_eur
        FROM claims
      `)
      .get();

    const revenueByChain = db
      .prepare(`
        SELECT
          c.parent_group as chain,
          COUNT(o.id) as orders_count,
          ROUND(SUM(o.total_eur), 2) as revenue_eur,
          ROUND(SUM(o.margin_eur), 2) as margin_eur,
          ROUND(SUM(o.total_pallets), 1) as pallets
        FROM orders o
        JOIN clients c ON c.id = o.client_id
        WHERE o.status != 'cancelled'
        GROUP BY c.parent_group
        ORDER BY revenue_eur DESC
      `)
      .all();

    const ordersByStatus = db
      .prepare(`
        SELECT status, COUNT(*) as count, ROUND(SUM(total_eur), 2) as total_eur
        FROM orders
        GROUP BY status
      `)
      .all();

    const recentOrders = db
      .prepare(`
        SELECT o.*, c.name as client_name, c.parent_group
        FROM orders o
        JOIN clients c ON c.id = o.client_id
        ORDER BY o.order_date DESC, o.created_at DESC
        LIMIT 6
      `)
      .all();

    const allLots = db
      .prepare(`
        SELECT l.*, p.name as product_name, p.sku, p.shelf_life_days, pr.name as provider_name
        FROM lots l
        JOIN products p ON p.id = l.product_id
        JOIN providers pr ON pr.id = l.provider_id
        WHERE l.available_cases > 0
        ORDER BY l.bbd_date ASC
      `)
      .all();

    const now = Date.now();
    const lotAlerts = allLots
      .map((l: any) => {
        const prodMs = new Date(l.production_date).getTime();
        const bbdMs = new Date(l.bbd_date).getTime();
        const totalSpan = Math.max(1, bbdMs - prodMs);
        const remainingMs = bbdMs - now;
        const remainingPct = Math.max(0, Math.min(100, Math.round((remainingMs / totalSpan) * 100)));
        const daysLeft = Math.ceil(remainingMs / (1000 * 60 * 60 * 24));
        return { ...l, remaining_shelf_life_pct: remainingPct, days_until_bbd: daysLeft };
      })
      .filter((l: any) => l.remaining_shelf_life_pct < 75 || l.temp_status !== 'ok' || l.status === 'quarantine');

    const activeShipments = db
      .prepare(`
        SELECT s.*, o.order_number, c.name as client_name
        FROM shipments s
        LEFT JOIN orders o ON o.id = s.order_id
        LEFT JOIN clients c ON c.id = o.client_id
        WHERE s.status != 'delivered'
        ORDER BY s.eta_date ASC
      `)
      .all();

    return {
      kpis: {
        revenue_eur: +revenueEur.toFixed(2),
        direct_revenue_eur: +directRevenueEur.toFixed(2),
        brokered_volume_eur: +brokeredVolumeEur.toFixed(2),
        commission_revenue_eur: +commissionRevenueEur.toFixed(2),
        margin_eur: +marginEur.toFixed(2),
        avg_margin_pct: avgMarginPct,
        total_orders: Number(orderStats?.total_orders || 0),
        active_orders: Number(orderStats?.active_orders || 0),
        total_pallets: +Number(orderStats?.total_pallets || 0).toFixed(1),
        clients_total: Number(clientCounts?.total || 0),
        clients_active: Number(clientCounts?.active || 0),
        clients_pipeline: Number(clientCounts?.pipeline || 0),
        annual_potential_eur: Number(clientCounts?.annual_potential_eur || 0),
        providers_active: Number(providerCounts?.active || 0),
        products_active: Number(productCount?.total || 0),
        shipments_in_transit: Number(shipmentStats?.in_transit || 0),
        temp_alerts: Number(shipmentStats?.temp_alerts || 0),
        open_claims: Number(claimStats?.open_claims || 0),
        open_exposure_eur: Number(claimStats?.open_exposure_eur || 0),
      },
      revenue_by_chain: revenueByChain,
      orders_by_status: ordersByStatus,
      recent_orders: recentOrders,
      lot_alerts: lotAlerts,
      active_shipments: activeShipments,
    };
  }
}
