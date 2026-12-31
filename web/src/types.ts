export type Language = 'es' | 'de';

export interface UserPermissions {
  can_manage_users: boolean;
  can_delete_master_data: boolean;
  can_view_all_commissions: boolean;
  can_view_own_commissions: boolean;
  can_manage_billing: boolean;
  can_edit_master_data: boolean;
  scope_clients: 'all' | 'assigned';
  [key: string]: boolean | string;
}

export interface PermissionDefinition {
  perm_key: string;
  label_de: string;
  label_es: string;
  description?: string | null;
  is_system: number;
}

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  preferred_language: Language;
  is_active?: boolean;
  permissions: UserPermissions;
}

export type NavSection =
  | 'dashboard'
  | 'inbox'
  | 'orders'
  | 'pipeline'
  | 'agreements'
  | 'clients'
  | 'providers'
  | 'products'
  | 'labels'
  | 'lots'
  | 'shipments'
  | 'claims'
  | 'team';

export interface SalesOpportunity {
  id: string;
  provider_id: string;
  provider_name?: string;
  product_id?: string | null;
  product_name?: string | null;
  product_sku?: string | null;
  client_id: string;
  client_name?: string;
  parent_group?: string;
  buyer_name?: string | null;
  rep_id?: string | null;
  rep_name?: string | null;
  status: string;
  sample_status: string;
  sample_sent_date?: string | null;
  quoted_price_eur?: number | null;
  quote_valid_until?: string | null;
  expected_annual_eur: number;
  projected_margin_pct?: number | null;
  next_followup_date?: string | null;
  next_action?: string | null;
  is_overdue?: boolean;
  notes?: string | null;
  activity_notes?: Array<{
    id: string;
    activity_type: string;
    summary: string;
    author: string;
    created_at: string;
  }>;
}

export interface LabelItem {
  id: string;
  provider_id: string;
  provider_name?: string;
  client_id: string;
  client_name?: string;
  product_id: string;
  product_name?: string;
  product_sku?: string;
  country_code: string;
  label_code: string;
  version: string;
  artwork_filename?: string | null;
  approval_status: string;
  stock_qty: number;
  min_stock_qty: number;
  lead_time_days: number;
  last_updated_at: string;
  open_print_orders?: number;
  is_low_stock?: boolean;
  notes?: string | null;
}

export interface OrderInboxItem {
  id: string;
  source_type: string;
  sender_email?: string;
  subject: string;
  filename?: string;
  raw_text: string;
  detected_client_id?: string | null;
  detected_client_name?: string | null;
  detected_po_ref?: string;
  detected_delivery_date?: string;
  detected_business_model: 'direct_sale' | 'commission';
  is_duplicate: number;
  duplicate_order_id?: string | null;
  duplicate_order_number?: string | null;
  status: 'pending_review' | 'confirmed' | 'rejected';
  created_order_id?: string | null;
  received_at: string;
  parsed: {
    client_id?: string | null;
    client_name?: string;
    po_ref?: string;
    delivery_date?: string;
    delivery_dc?: string;
    business_model?: 'direct_sale' | 'commission';
    commission_rate?: number;
    items?: Array<{
      product_id: string;
      sku?: string;
      product_name: string;
      provider_name?: string;
      cases_qty: number;
      unit_price_eur: number;
    }>;
  };
}

export interface OrderDelivery {
  id: string;
  order_id: string;
  delivery_number: string;
  rg_delivery_note_ref?: string | null;
  producer_delivery_note_ref?: string | null;
  delivery_date: string;
  ordered_cases: number;
  delivered_cases: number;
  variance_cases: number;
  is_partial: number;
  delay_days: number;
  status: string;
  notes?: string;
}

export interface CreditNote {
  id: string;
  credit_number: string;
  order_id: string;
  client_id: string;
  reason: string;
  amount_eur: number;
  affects_commission: number;
  status: string;
  notes?: string;
  created_at: string;
}

export interface CommercialAgreement {
  id: string;
  provider_id: string;
  provider_name?: string;
  client_id: string;
  client_name?: string;
  parent_group?: string;
  product_id?: string | null;
  product_name?: string | null;
  product_sku?: string | null;
  business_model: 'direct_sale' | 'commission';
  commission_type: string;
  commission_rate: number;
  purchase_price_eur?: number | null;
  sale_price_eur?: number | null;
  rep_id?: string | null;
  rep_name?: string | null;
  rep_commission_pct: number;
  valid_from: string;
  valid_to?: string | null;
  is_active: number;
  notes?: string;
}

export interface AuditLogEntry {
  id: string;
  user_id: string;
  user_name: string;
  entity_type: string;
  entity_id: string;
  action: string;
  summary: string;
  changes_json?: string | null;
  created_at: string;
}

export interface DashboardData {
  kpis: {
    revenue_eur: number;
    direct_revenue_eur?: number;
    brokered_volume_eur?: number;
    commission_revenue_eur?: number;
    margin_eur: number;
    avg_margin_pct: number;
    total_orders: number;
    active_orders: number;
    total_pallets: number;
    clients_total: number;
    clients_active: number;
    clients_pipeline: number;
    annual_potential_eur: number;
    providers_active: number;
    products_active: number;
    shipments_in_transit: number;
    temp_alerts: number;
    open_claims: number;
    open_exposure_eur: number;
  };
  revenue_by_chain: Array<{
    chain: string;
    orders_count: number;
    revenue_eur: number;
    margin_eur: number;
    pallets: number;
  }>;
  orders_by_status: Array<{
    status: string;
    count: number;
    total_eur: number;
  }>;
  recent_orders: Order[];
  lot_alerts: Lot[];
  active_shipments: Shipment[];
}

export interface ClientProductMapping {
  id: string;
  client_id: string;
  product_id: string;
  agreement_id?: string | null;
  customer_sku?: string | null;
  listed_status: 'listed' | 'offered' | 'suspended';
  agreed_price_eur: number;
  business_model: 'direct_sale' | 'commission';
  commission_rate: number;
  notes?: string | null;
  product_name?: string;
  spanish_name?: string;
  product_sku?: string;
  gtin?: string;
  category?: string;
  category_id?: string | null;
  category_name_de?: string | null;
  category_name_es?: string | null;
  provider_category_id?: string | null;
  provider_category_de?: string | null;
  provider_category_es?: string | null;
  catalog_price_eur?: number;
  provider_id?: string;
  provider_name?: string;
}

export interface Client {
  id: string;
  name: string;
  parent_group: string;
  client_type: string;
  lifecycle_stage: string;
  gln_code?: string;
  customer_number?: string;
  billing_address?: string;
  assigned_rep_id?: string;
  edi_enabled: number;
  city: string;
  country: string;
  delivery_dc?: string;
  contact_name?: string;
  contact_role?: string;
  contact_email?: string;
  contact_phone?: string;
  account_manager?: string;
  payment_terms: string;
  rebate_pct: number;
  min_shelf_life_pct: number;
  credit_limit_eur: number;
  annual_potential_eur: number;
  notes?: string;
  orders_count?: number;
  listed_products_count?: number;
  ytd_revenue_eur?: number;
  activities?: ClientActivity[];
  orders?: Order[];
  linked_products?: ClientProductMapping[];
}

export interface ClientActivity {
  id: string;
  client_id: string;
  activity_type: string;
  summary: string;
  author: string;
  created_at: string;
}

export interface ProviderCategory {
  id: string;
  provider_id: string;
  name_de: string;
  name_es: string;
  global_category_id?: string | null;
  global_category_de?: string | null;
  global_category_es?: string | null;
  description?: string | null;
  sort_order: number;
  products_count?: number;
}

export interface Provider {
  id: string;
  name: string;
  region: string;
  country: string;
  tax_id?: string;
  specialty: string;
  certifications: string;
  cert_expiry_date?: string;
  incoterms: string;
  lead_time_days: number;
  moq_pallets: number;
  temp_capability: string;
  payment_terms: string;
  sales_territory?: string;
  production_sites?: string;
  commission_default_pct?: number;
  contact_name?: string;
  contact_email?: string;
  contact_phone?: string;
  quality_rating: number;
  status: string;
  notes?: string;
  products_count?: number;
  categories_count?: number;
  stock_cases?: number;
  products?: Product[];
  categories?: ProviderCategory[];
}

export interface ProductCategory {
  id: string;
  slug: string;
  name_de: string;
  name_es: string;
  subcategories_de?: string | null;
  subcategories_es?: string | null;
  description_de?: string | null;
  description_es?: string | null;
  sort_order: number;
  is_active: number;
  products_count?: number;
}

export interface Product {
  id: string;
  provider_id: string;
  provider_name?: string;
  provider_region?: string;
  sku: string;
  gtin: string;
  name: string;
  spanish_name?: string;
  category: string;
  provider_category_id?: string | null;
  provider_category_de?: string | null;
  provider_category_es?: string | null;
  origin_do?: string;
  storage_regime: string;
  temp_range: string;
  shelf_life_days: number;
  units_per_case: number;
  cases_per_pallet: number;
  unit_weight_kg: number;
  exw_cost_eur: number;
  freight_cost_eur: number;
  wholesale_price_eur: number;
  landed_cost_eur?: number;
  margin_eur?: number;
  margin_pct?: number;
  allergens: string;
  certifications: string;
  available_cases?: number;
  listed_clients?: string | null;
  is_active: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string;
  lot_id?: string;
  sku?: string;
  gtin?: string;
  product_name?: string;
  provider_name?: string;
  lot_number?: string;
  bbd_date?: string;
  cases_qty: number;
  units_per_case?: number;
  unit_price_eur: number;
  unit_cost_eur: number;
  line_total_eur: number;
  line_margin_eur: number;
  pallets: number;
}

export interface Order {
  id: string;
  order_number: string;
  edi_po_reference?: string;
  client_id: string;
  client_name?: string;
  parent_group?: string;
  status: string;
  incoterms: string;
  order_date: string;
  requested_delivery_date: string;
  delivery_dc?: string;
  temp_regime: string;
  subtotal_eur: number;
  freight_eur: number;
  rebate_eur: number;
  total_eur: number;
  cost_total_eur: number;
  margin_eur: number;
  margin_pct: number;
  total_pallets: number;
  docs_cmr: number;
  docs_invoice: number;
  docs_packing_list: number;
  docs_sanitary: number;
  business_model?: 'direct_sale' | 'commission';
  commission_eur?: number;
  rep_id?: string | null;
  rep_commission_eur?: number;
  payment_status?: string;
  rg_delivery_note_ref?: string | null;
  producer_delivery_note_ref?: string | null;
  producer_invoice_ref?: string | null;
  producer_forwarded_at?: string | null;
  original_document_name?: string | null;
  notes?: string;
  line_count?: number;
  items?: OrderItem[];
  shipments?: Shipment[];
  deliveries?: OrderDelivery[];
  credit_notes?: CreditNote[];
}

export interface Lot {
  id: string;
  lot_number: string;
  product_id: string;
  product_name?: string;
  sku?: string;
  gtin?: string;
  storage_regime?: string;
  cases_per_pallet?: number;
  provider_id: string;
  provider_name?: string;
  provider_region?: string;
  production_date: string;
  bbd_date: string;
  initial_cases: number;
  available_cases: number;
  warehouse_location: string;
  temp_status: string;
  recorded_temp_c?: number;
  status: string;
  notes?: string;
  remaining_shelf_life_pct: number;
  days_until_bbd: number;
  edeka_compliant?: boolean;
}

export interface LotTrace {
  lot: Lot & { provider_email?: string; provider_phone?: string };
  affected_orders: Array<{
    id: string;
    order_number: string;
    edi_po_reference: string;
    order_date: string;
    requested_delivery_date: string;
    status: string;
    client_id: string;
    client_name: string;
    parent_group: string;
    contact_name: string;
    contact_email: string;
    contact_phone: string;
    cases_qty: number;
    line_total_eur: number;
  }>;
  affected_clients_count: number;
  total_shipped_cases: number;
  claims: Claim[];
}

export interface Shipment {
  id: string;
  shipment_number: string;
  order_id?: string;
  order_number?: string;
  client_name?: string;
  carrier: string;
  cmr_number: string;
  truck_plate?: string;
  origin_hub: string;
  destination_dc: string;
  departure_date: string;
  eta_date: string;
  temp_setpoint_c?: number;
  temp_recorded_c?: number;
  temp_alert: number;
  pallets_count: number;
  freight_cost_eur: number;
  status: string;
  notes?: string;
}

export interface Claim {
  id: string;
  claim_number: string;
  client_id: string;
  client_name?: string;
  parent_group?: string;
  order_id?: string;
  order_number?: string;
  lot_id?: string;
  lot_number?: string;
  category: string;
  severity: string;
  financial_impact_eur: number;
  status: string;
  description: string;
  root_cause?: string;
  corrective_action?: string;
  reported_date: string;
}
