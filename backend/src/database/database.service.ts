import { Injectable, OnModuleInit, OnModuleDestroy, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';

// Node 22.5+ and Node 26+ include built-in node:sqlite (zero native compilation on ARM64 Alpine)
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

export interface UserPermissions {
  can_manage_users: boolean;
  can_delete_master_data: boolean;
  can_view_all_commissions: boolean;
  can_view_own_commissions: boolean;
  can_manage_billing: boolean;
  can_edit_master_data: boolean;
  scope_clients: 'all' | 'assigned';
}

export interface SessionUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  preferred_language: 'es' | 'de';
  permissions: UserPermissions;
}

export const ROLE_DEFAULT_PERMISSIONS: Record<string, UserPermissions> = {
  admin: {
    can_manage_users: true,
    can_delete_master_data: true,
    can_view_all_commissions: true,
    can_view_own_commissions: true,
    can_manage_billing: true,
    can_edit_master_data: true,
    scope_clients: 'all',
  },
  commercial_admin: {
    can_manage_users: false,
    can_delete_master_data: true,
    can_view_all_commissions: true,
    can_view_own_commissions: true,
    can_manage_billing: true,
    can_edit_master_data: true,
    scope_clients: 'all',
  },
  field_sales: {
    can_manage_users: false,
    can_delete_master_data: false,
    can_view_all_commissions: false,
    can_view_own_commissions: true,
    can_manage_billing: false,
    can_edit_master_data: true,
    scope_clients: 'assigned',
  },
};

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  public db: any;
  public dbPath: string;

  constructor() {
    this.dbPath =
      process.env.SQLITE_DB_PATH ||
      path.resolve(__dirname, '../../data/rodriguez_group.sqlite');
  }

  onModuleInit() {
    fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    this.db = new DatabaseSync(this.dbPath);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.initSchema();
    this.runMigrations();
    this.seedIfEmpty();
    this.seedPhase1Data();
  }

  onModuleDestroy() {
    if (this.db) {
      this.db.close();
    }
  }

  public uuid(prefix: string): string {
    return `${prefix}-${crypto.randomBytes(4).toString('hex')}`;
  }

  public hashPassword(password: string, salt?: string): string {
    const s = salt || crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, s, 64).toString('hex');
    return `${s}:${derived}`;
  }

  public verifyPassword(password: string, stored: string): boolean {
    const [salt, key] = stored.split(':');
    if (!salt || !key) return false;
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(key, 'hex'), Buffer.from(derived, 'hex'));
  }

  public parsePermissions(raw: string | null | undefined, role: string): UserPermissions {
    const fallback = ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.field_sales;
    if (!raw) return { ...fallback };
    try {
      return { ...fallback, ...JSON.parse(raw) };
    } catch {
      return { ...fallback };
    }
  }

  public getOptionalSessionUser(authHeader?: string): SessionUser | null {
    if (!authHeader) return null;
    const m = authHeader.match(/^Bearer\s+(.+)$/i);
    if (!m) return null;
    const token = m[1].trim();
    const row = this.db
      .prepare(`
        SELECT u.id, u.email, u.full_name, u.role, u.preferred_language, u.permissions_json, s.expires_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND u.is_active = 1
      `)
      .get(token);
    if (!row) return null;
    if (new Date(row.expires_at).getTime() < Date.now()) {
      this.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      return null;
    }
    return {
      id: row.id,
      email: row.email,
      full_name: row.full_name,
      role: row.role,
      preferred_language: row.preferred_language,
      permissions: this.parsePermissions(row.permissions_json, row.role),
    };
  }

  public requireSessionUser(authHeader?: string): SessionUser {
    const user = this.getOptionalSessionUser(authHeader);
    if (!user) throw new UnauthorizedException('Authentication required');
    return user;
  }

  public requirePermission(
    authHeader: string | undefined,
    perm: keyof Omit<UserPermissions, 'scope_clients'>,
  ): SessionUser {
    const user = this.requireSessionUser(authHeader);
    if (!user.permissions[perm]) {
      throw new ForbiddenException(`Missing permission: ${perm}`);
    }
    return user;
  }

  public logAudit(
    user: SessionUser | null,
    entityType: string,
    entityId: string,
    action: 'create' | 'update' | 'delete' | 'import' | 'permission_change',
    summary: string,
    changes?: Record<string, any>,
  ) {
    try {
      this.db
        .prepare(`
          INSERT INTO audit_logs (id, user_id, user_name, entity_type, entity_id, action, summary, changes_json)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
        .run(
          this.uuid('aud'),
          user?.id || 'system',
          user?.full_name || 'System',
          entityType,
          entityId,
          action,
          summary,
          changes ? JSON.stringify(changes) : null,
        );
    } catch {
      // Never block primary transaction if audit write fails
    }
  }

  private ensureColumn(table: string, column: string, definition: string) {
    const cols = this.db.prepare(`PRAGMA table_info(${table})`).all();
    const exists = cols.some((c: any) => c.name === column);
    if (!exists) {
      this.db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition};`);
    }
  }

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'field_sales',
        preferred_language TEXT NOT NULL DEFAULT 'de' CHECK (preferred_language IN ('es', 'de')),
        permissions_json TEXT,
        password_hash TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS permission_definitions (
        perm_key TEXT PRIMARY KEY,
        label_de TEXT NOT NULL,
        label_es TEXT NOT NULL,
        description TEXT,
        is_system INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

      CREATE TABLE IF NOT EXISTS audit_logs (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_name TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT NOT NULL,
        action TEXT NOT NULL,
        summary TEXT NOT NULL,
        changes_json TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);

      CREATE TABLE IF NOT EXISTS clients (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        parent_group TEXT NOT NULL,
        client_type TEXT NOT NULL DEFAULT 'supermarket_chain',
        lifecycle_stage TEXT NOT NULL DEFAULT 'active',
        gln_code TEXT,
        edi_enabled INTEGER NOT NULL DEFAULT 1,
        city TEXT NOT NULL,
        country TEXT NOT NULL DEFAULT 'Germany',
        delivery_dc TEXT,
        contact_name TEXT,
        contact_role TEXT,
        contact_email TEXT,
        contact_phone TEXT,
        account_manager TEXT,
        payment_terms TEXT NOT NULL DEFAULT '30 days net',
        rebate_pct REAL NOT NULL DEFAULT 3.0,
        min_shelf_life_pct INTEGER NOT NULL DEFAULT 75,
        credit_limit_eur REAL NOT NULL DEFAULT 250000,
        annual_potential_eur REAL NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS client_contacts (
        id TEXT PRIMARY KEY,
        client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        full_name TEXT NOT NULL,
        department TEXT,
        role TEXT,
        email TEXT,
        phone TEXT,
        is_primary INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS client_activities (
        id TEXT PRIMARY KEY,
        client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        activity_type TEXT NOT NULL DEFAULT 'note',
        summary TEXT NOT NULL,
        author TEXT NOT NULL DEFAULT 'Manuel Rodríguez',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        region TEXT NOT NULL,
        country TEXT NOT NULL DEFAULT 'Spain',
        tax_id TEXT,
        specialty TEXT NOT NULL,
        certifications TEXT NOT NULL DEFAULT 'IFS Food',
        cert_expiry_date TEXT,
        incoterms TEXT NOT NULL DEFAULT 'EXW',
        lead_time_days INTEGER NOT NULL DEFAULT 7,
        moq_pallets INTEGER NOT NULL DEFAULT 4,
        temp_capability TEXT NOT NULL DEFAULT 'ambient',
        payment_terms TEXT NOT NULL DEFAULT '30 days net',
        contact_name TEXT,
        contact_email TEXT,
        contact_phone TEXT,
        quality_rating REAL NOT NULL DEFAULT 4.8,
        status TEXT NOT NULL DEFAULT 'active',
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS product_categories (
        id TEXT PRIMARY KEY,
        slug TEXT NOT NULL UNIQUE,
        name_de TEXT NOT NULL,
        name_es TEXT NOT NULL,
        subcategories_de TEXT,
        subcategories_es TEXT,
        description_de TEXT,
        description_es TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS provider_categories (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
        name_de TEXT NOT NULL,
        name_es TEXT NOT NULL,
        global_category_id TEXT REFERENCES product_categories(id) ON DELETE SET NULL,
        description TEXT,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_provider_categories_provider ON provider_categories(provider_id);

      CREATE TABLE IF NOT EXISTS products (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE RESTRICT,
        sku TEXT NOT NULL UNIQUE,
        gtin TEXT NOT NULL,
        name TEXT NOT NULL,
        spanish_name TEXT,
        category TEXT NOT NULL,
        origin_do TEXT,
        storage_regime TEXT NOT NULL DEFAULT 'ambient',
        temp_range TEXT NOT NULL DEFAULT '15-22°C',
        shelf_life_days INTEGER NOT NULL DEFAULT 365,
        units_per_case INTEGER NOT NULL DEFAULT 12,
        cases_per_pallet INTEGER NOT NULL DEFAULT 60,
        unit_weight_kg REAL NOT NULL DEFAULT 0.5,
        exw_cost_eur REAL NOT NULL,
        freight_cost_eur REAL NOT NULL DEFAULT 0.25,
        wholesale_price_eur REAL NOT NULL,
        allergens TEXT NOT NULL DEFAULT 'None',
        certifications TEXT NOT NULL DEFAULT 'IFS Food',
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS product_price_history (
        id TEXT PRIMARY KEY,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        exw_cost_eur REAL NOT NULL,
        wholesale_price_eur REAL NOT NULL,
        changed_by TEXT NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS client_product_mappings (
        id TEXT PRIMARY KEY,
        client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        customer_sku TEXT,
        listed_status TEXT NOT NULL DEFAULT 'listed',
        agreed_price_eur REAL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS commercial_agreements (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
        business_model TEXT NOT NULL CHECK (business_model IN ('direct_sale', 'commission')),
        commission_type TEXT NOT NULL DEFAULT 'pct_revenue',
        commission_rate REAL NOT NULL DEFAULT 0,
        purchase_price_eur REAL,
        sale_price_eur REAL,
        rep_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        rep_commission_pct REAL NOT NULL DEFAULT 0,
        valid_from TEXT NOT NULL DEFAULT (date('now')),
        valid_to TEXT,
        is_active INTEGER NOT NULL DEFAULT 1,
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS orders (
        id TEXT PRIMARY KEY,
        order_number TEXT NOT NULL UNIQUE,
        edi_po_reference TEXT,
        client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
        status TEXT NOT NULL DEFAULT 'confirmed',
        incoterms TEXT NOT NULL DEFAULT 'DDP',
        order_date TEXT NOT NULL,
        requested_delivery_date TEXT NOT NULL,
        delivery_dc TEXT,
        temp_regime TEXT NOT NULL DEFAULT 'ambient',
        subtotal_eur REAL NOT NULL DEFAULT 0,
        freight_eur REAL NOT NULL DEFAULT 0,
        rebate_eur REAL NOT NULL DEFAULT 0,
        total_eur REAL NOT NULL DEFAULT 0,
        cost_total_eur REAL NOT NULL DEFAULT 0,
        margin_eur REAL NOT NULL DEFAULT 0,
        margin_pct REAL NOT NULL DEFAULT 0,
        total_pallets REAL NOT NULL DEFAULT 0,
        docs_cmr INTEGER NOT NULL DEFAULT 1,
        docs_invoice INTEGER NOT NULL DEFAULT 1,
        docs_packing_list INTEGER NOT NULL DEFAULT 1,
        docs_sanitary INTEGER NOT NULL DEFAULT 0,
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS order_items (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
        lot_id TEXT,
        cases_qty INTEGER NOT NULL,
        unit_price_eur REAL NOT NULL,
        unit_cost_eur REAL NOT NULL,
        line_total_eur REAL NOT NULL,
        line_margin_eur REAL NOT NULL,
        pallets REAL NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS order_deliveries (
        id TEXT PRIMARY KEY,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        delivery_number TEXT NOT NULL,
        rg_delivery_note_ref TEXT,
        producer_delivery_note_ref TEXT,
        delivery_date TEXT NOT NULL,
        ordered_cases INTEGER NOT NULL DEFAULT 0,
        delivered_cases INTEGER NOT NULL DEFAULT 0,
        variance_cases INTEGER NOT NULL DEFAULT 0,
        is_partial INTEGER NOT NULL DEFAULT 0,
        delay_days INTEGER NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'delivered',
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS credit_notes (
        id TEXT PRIMARY KEY,
        credit_number TEXT NOT NULL UNIQUE,
        order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
        reason TEXT NOT NULL,
        amount_eur REAL NOT NULL,
        affects_commission INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'issued',
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS order_inbox (
        id TEXT PRIMARY KEY,
        source_type TEXT NOT NULL DEFAULT 'email',
        sender_email TEXT,
        subject TEXT NOT NULL,
        filename TEXT,
        raw_text TEXT NOT NULL,
        parsed_json TEXT NOT NULL,
        detected_client_id TEXT,
        detected_po_ref TEXT,
        detected_delivery_date TEXT,
        detected_business_model TEXT NOT NULL DEFAULT 'direct_sale',
        is_duplicate INTEGER NOT NULL DEFAULT 0,
        duplicate_order_id TEXT,
        status TEXT NOT NULL DEFAULT 'pending_review',
        created_order_id TEXT,
        received_at TEXT NOT NULL DEFAULT (datetime('now')),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS sales_opportunities (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
        product_id TEXT REFERENCES products(id) ON DELETE SET NULL,
        client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        buyer_name TEXT,
        rep_id TEXT REFERENCES users(id) ON DELETE SET NULL,
        status TEXT NOT NULL DEFAULT 'identified',
        sample_status TEXT NOT NULL DEFAULT 'none',
        sample_sent_date TEXT,
        quoted_price_eur REAL,
        quote_valid_until TEXT,
        expected_annual_eur REAL NOT NULL DEFAULT 0,
        next_followup_date TEXT,
        next_action TEXT,
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS opportunity_notes (
        id TEXT PRIMARY KEY,
        opportunity_id TEXT NOT NULL REFERENCES sales_opportunities(id) ON DELETE CASCADE,
        activity_type TEXT NOT NULL DEFAULT 'call',
        summary TEXT NOT NULL,
        author TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS labels (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE CASCADE,
        client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        country_code TEXT NOT NULL DEFAULT 'DE',
        label_code TEXT NOT NULL UNIQUE,
        version TEXT NOT NULL DEFAULT 'v1.0',
        artwork_filename TEXT,
        approval_status TEXT NOT NULL DEFAULT 'approved',
        stock_qty INTEGER NOT NULL DEFAULT 0,
        min_stock_qty INTEGER NOT NULL DEFAULT 5000,
        lead_time_days INTEGER NOT NULL DEFAULT 14,
        last_updated_at TEXT NOT NULL DEFAULT (datetime('now')),
        notes TEXT
      );

      CREATE TABLE IF NOT EXISTS label_orders (
        id TEXT PRIMARY KEY,
        label_id TEXT NOT NULL REFERENCES labels(id) ON DELETE CASCADE,
        order_qty INTEGER NOT NULL,
        printer_supplier TEXT NOT NULL,
        order_date TEXT NOT NULL DEFAULT (date('now')),
        expected_date TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'ordered',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS lots (
        id TEXT PRIMARY KEY,
        lot_number TEXT NOT NULL UNIQUE,
        product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
        provider_id TEXT NOT NULL REFERENCES providers(id) ON DELETE RESTRICT,
        production_date TEXT NOT NULL,
        bbd_date TEXT NOT NULL,
        initial_cases INTEGER NOT NULL,
        available_cases INTEGER NOT NULL,
        warehouse_location TEXT NOT NULL,
        temp_status TEXT NOT NULL DEFAULT 'ok',
        recorded_temp_c REAL,
        status TEXT NOT NULL DEFAULT 'available',
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS shipments (
        id TEXT PRIMARY KEY,
        shipment_number TEXT NOT NULL UNIQUE,
        order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
        carrier TEXT NOT NULL,
        cmr_number TEXT NOT NULL,
        truck_plate TEXT,
        origin_hub TEXT NOT NULL,
        destination_dc TEXT NOT NULL,
        departure_date TEXT NOT NULL,
        eta_date TEXT NOT NULL,
        temp_setpoint_c REAL,
        temp_recorded_c REAL,
        temp_alert INTEGER NOT NULL DEFAULT 0,
        pallets_count REAL NOT NULL DEFAULT 0,
        freight_cost_eur REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'in_transit',
        notes TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS claims (
        id TEXT PRIMARY KEY,
        claim_number TEXT NOT NULL UNIQUE,
        client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE RESTRICT,
        order_id TEXT REFERENCES orders(id) ON DELETE SET NULL,
        lot_id TEXT REFERENCES lots(id) ON DELETE SET NULL,
        category TEXT NOT NULL,
        severity TEXT NOT NULL DEFAULT 'medium',
        financial_impact_eur REAL NOT NULL DEFAULT 0,
        status TEXT NOT NULL DEFAULT 'open',
        description TEXT NOT NULL,
        root_cause TEXT,
        corrective_action TEXT,
        reported_date TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
    `);
  }

  private runMigrations() {
    // Safe additive migrations for existing SQLite databases
    this.ensureColumn('users', 'permissions_json', 'TEXT');

    // Extended Providers (02A)
    this.ensureColumn('providers', 'sales_territory', "TEXT DEFAULT 'DACH'");
    this.ensureColumn('providers', 'production_sites', 'TEXT');
    this.ensureColumn('providers', 'commission_default_pct', 'REAL DEFAULT 5.0');
    this.ensureColumn('providers', 'lexware_contact_id', 'TEXT');

    // Extended Clients (02B)
    this.ensureColumn('clients', 'customer_number', 'TEXT');
    this.ensureColumn('clients', 'parent_client_id', 'TEXT');
    this.ensureColumn('clients', 'billing_address', 'TEXT');
    this.ensureColumn('clients', 'assigned_rep_id', 'TEXT');
    this.ensureColumn('clients', 'lexware_contact_id', 'TEXT');

    // Extended Products (02C)
    this.ensureColumn('products', 'ingredients_de', 'TEXT');
    this.ensureColumn('products', 'ingredients_es', 'TEXT');
    this.ensureColumn('products', 'customer_sku', 'TEXT');
    this.ensureColumn('products', 'lexware_article_id', 'TEXT');
    this.ensureColumn('products', 'provider_category_id', 'TEXT');

    // Dual Business Model & Controlling on Orders (03A/03B)
    this.ensureColumn('orders', 'business_model', "TEXT NOT NULL DEFAULT 'direct_sale'");
    this.ensureColumn('orders', 'commission_eur', 'REAL NOT NULL DEFAULT 0');
    this.ensureColumn('orders', 'rep_id', 'TEXT');
    this.ensureColumn('orders', 'rep_commission_eur', 'REAL NOT NULL DEFAULT 0');
    this.ensureColumn('orders', 'producer_delivery_note_ref', 'TEXT');
    this.ensureColumn('orders', 'producer_invoice_ref', 'TEXT');
    this.ensureColumn('orders', 'payment_status', "TEXT NOT NULL DEFAULT 'open'");
    this.ensureColumn('orders', 'lexware_invoice_id', 'TEXT');
    this.ensureColumn('orders', 'rg_delivery_note_ref', 'TEXT');
    this.ensureColumn('orders', 'producer_forwarded_at', 'TEXT');
    this.ensureColumn('orders', 'original_document_name', 'TEXT');

    // Extended Goods Stock columns on Lots (06)
    this.ensureColumn('lots', 'reserved_cases', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('lots', 'planned_production_cases', 'INTEGER NOT NULL DEFAULT 0');
    this.ensureColumn('lots', 'expected_inbound_date', 'TEXT');
    this.ensureColumn('lots', 'min_stock_cases', 'INTEGER NOT NULL DEFAULT 50');

    // Extended Client-Product Authorized Listings (02B/02C)
    this.ensureColumn('client_product_mappings', 'agreement_id', 'TEXT');
    this.ensureColumn('client_product_mappings', 'business_model', "TEXT NOT NULL DEFAULT 'direct_sale'");
    this.ensureColumn('client_product_mappings', 'commission_rate', 'REAL NOT NULL DEFAULT 0');
    this.ensureColumn('client_product_mappings', 'notes', 'TEXT');
  }

  private seedPhase1Data() {
    // Seed built-in permission definitions (custom permissions can be added at runtime)
    const insPerm = this.db.prepare(`
      INSERT OR IGNORE INTO permission_definitions (perm_key, label_de, label_es, description, is_system)
      VALUES (?, ?, ?, ?, 1)
    `);
    const builtInPerms = [
      ['can_manage_users', 'Benutzerrechte', 'Gestión usuarios', 'Anlegen/Bearbeiten von Benutzern und Berechtigungen'],
      ['can_delete_master_data', 'Stammdaten löschen', 'Borrar maestros', 'Löschen von Kunden, Produzenten, Artikeln und Aufträgen'],
      ['can_view_all_commissions', 'Alle Provisionen', 'Todas comisiones', 'Einsicht in sämtliche Provisionen aller Mitarbeiter'],
      ['can_view_own_commissions', 'Eigene Provisionen', 'Propias comisiones', 'Einsicht in die eigenen Provisionen'],
      ['can_manage_billing', 'Rechnungen / LS', 'Facturación / Albaranes', 'Erstellung von Lieferscheinen, Waren- und Provisionsrechnungen'],
      ['can_edit_master_data', 'Stammdaten pflegen', 'Editar maestros', 'Anlegen und Bearbeiten von Kunden, Produzenten und Produkten'],
    ];
    for (const bp of builtInPerms) insPerm.run(...bp);

    // 1. Seed the 4 real Rodriguez Group team members (Manuel, Nadine, Sascha, Ignacio)
    const demoPass = this.hashPassword('rodriguez2026');
    const upsertUser = this.db.prepare(`
      INSERT OR IGNORE INTO users (id, email, full_name, role, preferred_language, permissions_json, password_hash)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);

    const team = [
      ['usr-manuel', 'manuel@rodriguez-group.de', 'Manuel Rodríguez', 'admin', 'de', JSON.stringify(ROLE_DEFAULT_PERMISSIONS.admin)],
      ['usr-nadine', 'nadine@rodriguez-group.de', 'Nadine Weber', 'commercial_admin', 'de', JSON.stringify(ROLE_DEFAULT_PERMISSIONS.commercial_admin)],
      ['usr-sascha', 'sascha@rodriguez-group.de', 'Sascha Richter', 'field_sales', 'de', JSON.stringify(ROLE_DEFAULT_PERMISSIONS.field_sales)],
      ['usr-ignacio', 'ignacio@rodriguez-group.de', 'Ignacio Navarro', 'field_sales', 'es', JSON.stringify(ROLE_DEFAULT_PERMISSIONS.field_sales)],
    ];
    for (const u of team) {
      upsertUser.run(u[0], u[1], u[2], u[3], u[4], u[5], demoPass);
    }

    // Ensure existing legacy users also have valid permissions_json
    this.db
      .prepare("UPDATE users SET permissions_json = ? WHERE permissions_json IS NULL")
      .run(JSON.stringify(ROLE_DEFAULT_PERMISSIONS.admin));

    // Assign field reps to seeded clients if not yet assigned
    this.db.prepare("UPDATE clients SET assigned_rep_id = 'usr-sascha', customer_number = 'KD-1001' WHERE id = 'cli-edeka-rr' AND assigned_rep_id IS NULL").run();
    this.db.prepare("UPDATE clients SET assigned_rep_id = 'usr-sascha', customer_number = 'KD-1002' WHERE id = 'cli-rewe-west' AND assigned_rep_id IS NULL").run();
    this.db.prepare("UPDATE clients SET assigned_rep_id = 'usr-ignacio', customer_number = 'KD-1003' WHERE id = 'cli-kaufland' AND assigned_rep_id IS NULL").run();
    this.db.prepare("UPDATE clients SET assigned_rep_id = 'usr-ignacio', customer_number = 'KD-1004' WHERE id = 'cli-aldi-sued' AND assigned_rep_id IS NULL").run();
    this.db.prepare("UPDATE clients SET assigned_rep_id = 'usr-sascha', customer_number = 'KD-1005' WHERE id = 'cli-edeka-sb' AND assigned_rep_id IS NULL").run();
    this.db.prepare("UPDATE clients SET assigned_rep_id = 'usr-ignacio', customer_number = 'KD-1006' WHERE id = 'cli-metro' AND assigned_rep_id IS NULL").run();

    // 2. Seed Manuel's real Spanish producer examples (Discefa, Goikoa, Angulas Aguinaga)
    const insProv = this.db.prepare(`
      INSERT OR IGNORE INTO providers (
        id, name, region, country, tax_id, specialty, certifications, cert_expiry_date,
        incoterms, lead_time_days, moq_pallets, temp_capability, payment_terms,
        contact_name, contact_email, contact_phone, quality_rating, status, notes,
        sales_territory, production_sites, commission_default_pct
      ) VALUES (?, ?, ?, 'Spain', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
    `);
    insProv.run(
      'prov-discefa', 'Discefa S.L.', 'Galicia (A Coruña)', 'ES-B15104221',
      'Gekochter & Tiefgekühlter Pulpo (Octopus)', 'IFS Food v8, BRCGS, MSC', '2027-08-31',
      'FCA', 5, 4, 'chilled', '30 days net', 'Marta Vázquez', 'export@discefa.com', '+34 981 648000',
      4.9, 'Weltmarktführer für Pulpo; Vertriebsvertretung DACH & Osteuropa (DE/PL/BG).',
      'DACH, Polen, Bulgarien', 'Cambre (A Coruña)', 5.0,
    );
    insProv.run(
      'prov-goikoa', 'Embutidos Goikoa S.A.', 'Navarra (Sangüesa)', 'ES-A31018841',
      'Chorizo, Fuet, Salami & Tapas-Spezialitäten', 'IFS Food v8, BRCGS', '2027-05-15',
      'FCA', 4, 4, 'chilled', '30 days net', 'Iñaki Etxebarria', 'export@goikoa.com', '+34 948 870112',
      4.8, 'Starker Partner für deutsche LEH-Aktionen und Eigenmarken.',
      'Deutschland, Österreich', 'Sangüesa (Navarra)', 4.5,
    );
    insProv.run(
      'prov-aguinaga', 'Angulas Aguinaga S.A.', 'País Vasco (Irura)', 'ES-A20055911',
      'La Gula del Norte, Krissia & Seafood Convenience', 'IFS Food v8, MSC, ASC', '2027-10-01',
      'DAP', 5, 6, 'chilled', '45 days net', 'Aitor Mendizabal', 'dach@angulas-aguinaga.es', '+34 943 691350',
      4.9, 'Innovative gekühlte Fisch- und Surimi-Spezialitäten für REWE & Kaufland.',
      'DACH', 'Irura (Gipuzkoa), Burgos', 4.5,
    );

    // Seed flagship products for Discefa, Goikoa, Angulas Aguinaga
    const insProd = this.db.prepare(`
      INSERT OR IGNORE INTO products (
        id, provider_id, sku, gtin, name, spanish_name, category, origin_do,
        storage_regime, temp_range, shelf_life_days, units_per_case, cases_per_pallet,
        unit_weight_kg, exw_cost_eur, freight_cost_eur, wholesale_price_eur,
        allergens, certifications, ingredients_de, ingredients_es
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insProd.run(
      'prod-discefa-pulpo', 'prov-discefa', 'RG-PUL-001', '8412345007016',
      'Discefa Pulpo-Tentakel gegart 250g', 'Pulpo Cocido Tentáculo Discefa 250g',
      'Seafood & Conservas', 'Galicia (Atlantik)', 'chilled', '0-4°C', 60, 12, 80, 0.25,
      6.40, 0.35, 8.95, 'Molluscs', 'IFS Food v8, MSC',
      'Krake (Octopus vulgaris), Wasser, Salz', 'Pulpo (Octopus vulgaris), agua, sal',
    );
    insProd.run(
      'prod-goikoa-chorizo', 'prov-goikoa', 'RG-GOI-001', '8412345008013',
      'Goikoa Chorizo Extra Mild 150g', 'Chorizo Extra Dulce Goikoa 150g',
      'Cured Meats & Jamón', 'Navarra', 'chilled', '2-7°C', 120, 18, 90, 0.15,
      1.85, 0.16, 2.75, 'None', 'IFS Food v8',
      'Schweinefleisch, Paprika, Salz, Knoblauch', 'Carne de cerdo, pimentón, sal, ajo',
    );
    insProd.run(
      'prod-aguinaga-krissia', 'prov-aguinaga', 'RG-AGU-001', '8412345009010',
      'Krissia Surimi-Sticks 200g', 'Barritas de Surimi Krissia 200g',
      'Seafood & Conservas', 'País Vasco', 'chilled', '0-4°C', 45, 16, 84, 0.20,
      1.90, 0.18, 2.85, 'Fish, Egg', 'IFS Food v8, MSC',
      'Alaska-Seelachs (Surimi), Wasser, Eiweiß, Rapsöl', 'Surimi de abadejo de Alaska, agua, clara de huevo, aceite de colza',
    );

    // 3. Seed Dual Business Model Commercial Agreements if empty
    const agrCount = this.db.prepare('SELECT COUNT(*) as c FROM commercial_agreements').get();
    if (!agrCount || agrCount.c === 0) {
      const insAgr = this.db.prepare(`
        INSERT INTO commercial_agreements (
          id, provider_id, client_id, product_id, business_model, commission_type,
          commission_rate, purchase_price_eur, sale_price_eur, rep_id, rep_commission_pct,
          valid_from, valid_to, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insAgr.run(
        'agr-01', 'prov-discefa', 'cli-rewe-west', 'prod-discefa-pulpo', 'commission', 'pct_revenue',
        5.5, 6.40, 8.95, 'usr-sascha', 1.2, '2026-01-01', '2027-12-31',
        'Vermittlungsgeschäft: Discefa fakturiert direkt an REWE West; Rodriguez Group erhält 5,5% Provision.',
      );
      insAgr.run(
        'agr-02', 'prov-discefa', 'cli-kaufland', 'prod-discefa-pulpo', 'commission', 'pct_revenue',
        5.0, 6.30, 8.70, 'usr-ignacio', 1.0, '2026-01-01', '2027-12-31',
        'Kaufland DE/PL/BG Länderetiketten über Etikettenlager; 5,0% Provision an Rodriguez Group.',
      );
      insAgr.run(
        'agr-03', 'prov-goikoa', 'cli-edeka-rr', 'prod-goikoa-chorizo', 'direct_sale', 'pct_revenue',
        3.5, 1.85, 2.75, 'usr-sascha', 1.5, '2026-01-01', '2027-12-31',
        'Warenverkauf: RG fakturiert EDEKA & erhält Produzentenrechnung; bei Ankunft 3,5% Provision an Goikoa; Kundenzahlung deckt Produzentenrechnung.',
      );
      insAgr.run(
        'agr-04', 'prov-aguinaga', 'cli-rewe-west', 'prod-aguinaga-krissia', 'commission', 'pct_revenue',
        4.5, 1.90, 2.85, 'usr-sascha', 1.0, '2026-01-01', '2027-12-31',
        'Provisionsgeschäft: Angulas Aguinaga fakturiert REWE West direkt; RG fakturiert 4,5% Provision an Produzent.',
      );
      insAgr.run(
        'agr-05', 'prov-jaen', 'cli-rewe-west', 'prod-evoo-500', 'direct_sale', 'pct_revenue',
        3.0, 4.45, 6.20, 'usr-sascha', 1.0, '2026-01-01', '2027-12-31',
        'Warenverkauf: RG fakturiert REWE & erhält Produzentenrechnung; 3,0% Provision an Aceites Sierra Mágina bei Ankunft.',
      );
    }

    // 4. Seed 2 Commission Brokerage Orders so Controlling immediately displays both models
    const commOrd = this.db.prepare("SELECT COUNT(*) as c FROM orders WHERE business_model = 'commission'").get();
    if (!commOrd || commOrd.c === 0) {
      this.db.prepare(`
        INSERT OR IGNORE INTO orders (
          id, order_number, edi_po_reference, client_id, status, incoterms,
          order_date, requested_delivery_date, delivery_dc, temp_regime,
          subtotal_eur, freight_eur, rebate_eur, total_eur, cost_total_eur,
          margin_eur, margin_pct, total_pallets,
          business_model, commission_eur, rep_id, rep_commission_eur,
          producer_delivery_note_ref, payment_status, notes
        ) VALUES (
          'ord-comm-01', 'RG-2026-2001', 'REWE-PULPO-9012', 'cli-rewe-west', 'delivered', 'DAP',
          '2026-12-20', '2026-12-27', 'REWE Lager Dortmund-Asseln', 'chilled',
          34368.00, 0, 0, 34368.00, 0, 1890.24, 5.5, 4.0,
          'commission', 1890.24, 'usr-sascha', 412.42,
          'DISC-LS-2026-8812', 'invoiced', 'Vermittlungsauftrag Discefa Pulpo (5,5% Provision Rodriguez Group, 1,2% Sascha).'
        )
      `).run();

      this.db.prepare(`
        INSERT OR IGNORE INTO orders (
          id, order_number, edi_po_reference, client_id, status, incoterms,
          order_date, requested_delivery_date, delivery_dc, temp_regime,
          subtotal_eur, freight_eur, rebate_eur, total_eur, cost_total_eur,
          margin_eur, margin_pct, total_pallets,
          business_model, commission_eur, rep_id, rep_commission_eur,
          producer_delivery_note_ref, payment_status, notes
        ) VALUES (
          'ord-comm-02', 'RG-2026-2002', 'KFL-PULPO-4418', 'cli-kaufland', 'in_transit', 'DAP',
          '2026-12-28', '2027-01-03', 'Kaufland Logistik Möckmühl', 'chilled',
          25056.00, 0, 0, 25056.00, 0, 1252.80, 5.0, 3.0,
          'commission', 1252.80, 'usr-ignacio', 250.56,
          'DISC-LS-2026-8904', 'open', 'Vermittlungsauftrag Discefa Pulpo DE-Etikett (5,0% Provision Rodriguez Group, 1,0% Ignacio).'
        )
      `).run();
    }

    // Seed initial Phase 2 Order Inbox items (3 realistic incoming emails including 1 duplicate)
    const inboxCount = this.db.prepare('SELECT COUNT(*) as c FROM order_inbox').get();
    if (!inboxCount || inboxCount.c === 0) {
      const insInbox = this.db.prepare(`
        INSERT INTO order_inbox (
          id, source_type, sender_email, subject, filename, raw_text, parsed_json,
          detected_client_id, detected_po_ref, detected_delivery_date,
          detected_business_model, is_duplicate, duplicate_order_id, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review')
      `);

      insInbox.run(
        'inb-01',
        'email',
        'bestellung@rewe-group.com',
        'REWE West Bestellung PO REWE-W-2027-0114 — Discefa Pulpo 250g',
        'REWE-W-2027-0114.pdf',
        'REWE Group Region West (GLN 4388844000005)\nBestellnummer: REWE-W-2027-0114\nLiefertermin Fixtermin: 2027-01-08\nLieferadresse: REWE Lager Dortmund-Asseln\nPosition 1: 8412345007016 Discefa Pulpo-Tentakel gegart 250g | 120 Kartons | 8,95 EUR',
        JSON.stringify({
          client_id: 'cli-rewe-west',
          client_name: 'REWE Group Region West',
          po_ref: 'REWE-W-2027-0114',
          delivery_date: '2027-01-08',
          delivery_dc: 'REWE Lager Dortmund-Asseln',
          business_model: 'commission',
          commission_rate: 5.5,
          items: [
            {
              product_id: 'prod-discefa-pulpo',
              sku: 'RG-PUL-001',
              product_name: 'Discefa Pulpo-Tentakel gegart 250g',
              provider_name: 'Discefa S.L.',
              cases_qty: 120,
              unit_price_eur: 8.95,
            },
          ],
        }),
        'cli-rewe-west',
        'REWE-W-2027-0114',
        '2027-01-08',
        'commission',
        0,
        null,
      );

      insInbox.run(
        'inb-02',
        'excel_upload',
        'einkauf@edeka-rr.de',
        'EDEKA Rhein-Ruhr Wochenbestellung EDK-RR-2027-0208 (Excel)',
        'EDEKA_KW02_2027.xlsx',
        'EDEKA Rhein-Ruhr (GLN 4311501000002)\nPO: EDK-RR-2027-0208\nFixtermin: 2027-01-09\n1) RG-GOI-001 Goikoa Chorizo Extra Mild 150g — 90 Kartons — 2,75 EUR\n2) RG-OIL-001 Extra Virgin Olive Oil Picual 500ml — 75 Kartons — 6,20 EUR',
        JSON.stringify({
          client_id: 'cli-edeka-rr',
          client_name: 'EDEKA Rhein-Ruhr',
          po_ref: 'EDK-RR-2027-0208',
          delivery_date: '2027-01-09',
          delivery_dc: 'EDEKA Lager Moers (Tor 14-22)',
          business_model: 'direct_sale',
          commission_rate: 0,
          items: [
            {
              product_id: 'prod-goikoa-chorizo',
              sku: 'RG-GOI-001',
              product_name: 'Goikoa Chorizo Extra Mild 150g',
              provider_name: 'Embutidos Goikoa S.A.',
              cases_qty: 90,
              unit_price_eur: 2.75,
            },
            {
              product_id: 'prod-evoo-500',
              sku: 'RG-OIL-001',
              product_name: 'Extra Virgin Olive Oil Picual 500ml',
              provider_name: 'Aceites Sierra Mágina S.A.',
              cases_qty: 75,
              unit_price_eur: 6.20,
            },
          ],
        }),
        'cli-edeka-rr',
        'EDK-RR-2027-0208',
        '2027-01-09',
        'direct_sale',
        0,
        null,
      );

      insInbox.run(
        'inb-03',
        'email',
        'edi-gateway@edeka-rr.de',
        'FW: Bestellung EDK-RR-884120 (Duplikat-Test)',
        'EDK-RR-884120_copy.pdf',
        'EDEKA Rhein-Ruhr\nBestellnummer: EDK-RR-884120\nLiefertermin: 2026-12-31\nJamón Ibérico 80g — 120 Kartons',
        JSON.stringify({
          client_id: 'cli-edeka-rr',
          client_name: 'EDEKA Rhein-Ruhr',
          po_ref: 'EDK-RR-884120',
          delivery_date: '2026-12-31',
          delivery_dc: 'EDEKA Lager Moers (Tor 14-22)',
          business_model: 'direct_sale',
          commission_rate: 0,
          items: [
            {
              product_id: 'prod-jamon-80g',
              sku: 'RG-MEAT-001',
              product_name: 'Jamón Ibérico de Bellota Sliced 80g',
              provider_name: 'Jamones Ibéricos de Guijuelo S.L.',
              cases_qty: 120,
              unit_price_eur: 6.95,
            },
          ],
        }),
        'cli-edeka-rr',
        'EDK-RR-884120',
        '2026-12-31',
        'direct_sale',
        1,
        'ord-1001',
      );
    }

    // Seed Phase 4 CRM Sales Opportunities (11-status pipeline)
    const oppCount = this.db.prepare('SELECT COUNT(*) as c FROM sales_opportunities').get();
    if (!oppCount || oppCount.c === 0) {
      const insOpp = this.db.prepare(`
        INSERT INTO sales_opportunities (
          id, provider_id, product_id, client_id, buyer_name, rep_id, status,
          sample_status, sample_sent_date, quoted_price_eur, quote_valid_until,
          expected_annual_eur, next_followup_date, next_action, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insOpp.run(
        'opp-01', 'prov-discefa', 'prod-discefa-pulpo', 'cli-rewe-west', 'Thomas Klein', 'usr-sascha',
        'price_negotiation', 'delivered', '2026-12-12', 8.95, '2027-02-28', 420000,
        '2027-01-03', 'Nachfassen Preisstaffel ab 10 Paletten/Monat', 'Verkostung bei REWE West sehr positiv; finale WKZ-Staffel offen.',
      );
      insOpp.run(
        'opp-02', 'prov-goikoa', 'prod-goikoa-chorizo', 'cli-aldi-sued', 'Dr. Katrin Richter', 'usr-ignacio',
        'sample_sent', 'sent', '2026-12-26', 2.60, '2027-03-15', 680000,
        '2027-01-05', 'Feedback zu Spanische Woche Aktionsmuster einholen', 'Musterkarton mit Chorizo & Fuet per Kühlkurier an Mülheim gesendet.',
      );
      insOpp.run(
        'opp-03', 'prov-aguinaga', 'prod-aguinaga-krissia', 'cli-kaufland', 'Stefan Becker', 'usr-ignacio',
        'quote_sent', 'delivered', '2026-12-15', 2.85, '2027-01-31', 350000,
        '2026-12-30', 'Telefonat mit Einkauf zur Listungsentscheidung Q1', 'Überfällige Wiedervorlage — Angebot gültig bis Ende Januar.',
      );
      insOpp.run(
        'opp-04', 'prov-discefa', 'prod-discefa-pulpo', 'cli-edeka-rr', 'Markus Weber', 'usr-sascha',
        'listed', 'delivered', '2026-11-10', 9.10, '2027-12-31', 510000,
        '2027-01-20', 'Quartalsreview Abverkauf & Sommer-Aktion', 'Erfolgreich gelistet in 180 EDEKA Rhein-Ruhr Märkten.',
      );
      insOpp.run(
        'opp-05', 'prov-jaen', 'prod-evoo-bio', 'cli-alnatura', 'Miriam Scholz', 'usr-sascha',
        'meeting_scheduled', 'requested', null, 7.15, '2027-02-15', 240000,
        '2027-01-07', 'Vor-Ort-Termin in Darmstadt mit Bio-Zertifikaten', 'EU-Bio & Demeter-Prüfung angefordert.',
      );
    }

    // Seed Phase 4 Country-Specific Label Inventory (Kaufland DE/PL/BG Pulpo etc.)
    const lblCount = this.db.prepare('SELECT COUNT(*) as c FROM labels').get();
    if (!lblCount || lblCount.c === 0) {
      const insLbl = this.db.prepare(`
        INSERT INTO labels (
          id, provider_id, client_id, product_id, country_code, label_code, version,
          artwork_filename, approval_status, stock_qty, min_stock_qty, lead_time_days, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insLbl.run(
        'lbl-01', 'prov-discefa', 'cli-kaufland', 'prod-discefa-pulpo', 'DE',
        'LBL-KFL-DE-PUL', 'v3.1', 'Kaufland_DE_Pulpo_250g_v3.1_print.pdf',
        'approved', 18500, 8000, 12, 'Deutsches Etikett inkl. Nutri-Score & MSC-Logo.',
      );
      insLbl.run(
        'lbl-02', 'prov-discefa', 'cli-kaufland', 'prod-discefa-pulpo', 'PL',
        'LBL-KFL-PL-PUL', 'v2.0', 'Kaufland_PL_Pulpo_250g_v2.0_print.pdf',
        'approved', 3200, 5000, 14, 'MINDESTBESTAND UNTERSCHRITTEN — Polnische Druckdatei freigegeben.',
      );
      insLbl.run(
        'lbl-03', 'prov-discefa', 'cli-kaufland', 'prod-discefa-pulpo', 'BG',
        'LBL-KFL-BG-PUL', 'v1.4', 'Kaufland_BG_Pulpo_250g_v1.4_print.pdf',
        'approved', 1800, 4000, 16, 'MINDESTBESTAND UNTERSCHRITTEN — Bulgarische Kyrillisch-Version.',
      );
      insLbl.run(
        'lbl-04', 'prov-goikoa', 'cli-edeka-rr', 'prod-goikoa-chorizo', 'DE',
        'LBL-EDK-DE-GOI', 'v4.0', 'EDEKA_DE_Goikoa_Chorizo_150g_v4.0.pdf',
        'approved', 24000, 10000, 10, 'Standard-Rücketikett DE mit Allergenkennzeichnung.',
      );
      insLbl.run(
        'lbl-05', 'prov-aguinaga', 'cli-rewe-west', 'prod-aguinaga-krissia', 'DE',
        'LBL-REWE-DE-KRI', 'v1.2', 'REWE_DE_Krissia_200g_v1.2_draft.pdf',
        'pending_client', 9500, 6000, 14, 'Wartet auf finale Druckfreigabe durch REWE Qualitätsmanagement.',
      );
    }

    // Seed Client <-> Product Authorized Listings per Agreement (idempotent across existing DBs)
    const insCpm = this.db.prepare(`
      INSERT OR IGNORE INTO client_product_mappings (
        id, client_id, product_id, agreement_id, customer_sku, listed_status,
        agreed_price_eur, business_model, commission_rate, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const seedMappings: Array<[string, string, string, string | null, string, string, number, string, number, string]> = [
      // REWE Group Region West
      ['cpm-01', 'cli-rewe-west', 'prod-discefa-pulpo', 'agr-01', 'REWE-88120', 'listed', 8.95, 'commission', 5.5, 'Gelistet in REWE Region West (Provisionsgeschäft 5,5%)'],
      ['cpm-02', 'cli-rewe-west', 'prod-aguinaga-krissia', 'agr-04', 'REWE-91402', 'listed', 2.85, 'commission', 4.5, 'Kühlregal Convenience REWE West'],
      ['cpm-03', 'cli-rewe-west', 'prod-evoo-500', 'agr-05', 'REWE-44019', 'listed', 6.20, 'direct_sale', 3.0, 'Warenverkauf AOVE Picual 500ml'],
      ['cpm-09', 'cli-rewe-west', 'prod-goikoa-chorizo', null, 'REWE-61204', 'listed', 2.75, 'direct_sale', 3.5, 'SB-Wurst Tapas-Sortiment REWE West'],
      // Kaufland Warenhandel GmbH
      ['cpm-04', 'cli-kaufland', 'prod-discefa-pulpo', 'agr-02', 'KFL-44012', 'listed', 8.70, 'commission', 5.0, 'Kaufland DE/PL/BG Pulpo-Vereinbarung'],
      ['cpm-10', 'cli-kaufland', 'prod-goikoa-chorizo', null, 'KFL-33108', 'listed', 2.65, 'direct_sale', 3.5, 'Aktions- & Standardsortiment Kaufland DE'],
      ['cpm-11', 'cli-kaufland', 'prod-evoo-500', null, 'KFL-20415', 'listed', 6.05, 'direct_sale', 3.0, 'Mediterrane Öle Kaufland Zentrallager'],
      ['cpm-12', 'cli-kaufland', 'prod-rioja-crianza', null, 'KFL-80921', 'offered', 5.70, 'direct_sale', 3.0, 'Weinabteilung Spanien-Aktion'],
      // EDEKA Rhein-Ruhr
      ['cpm-05', 'cli-edeka-rr', 'prod-goikoa-chorizo', 'agr-03', 'EDK-77104', 'listed', 2.75, 'direct_sale', 3.5, 'Warenverkauf EDEKA Rhein-Ruhr (3,5% Prov. bei Ankunft)'],
      ['cpm-06', 'cli-edeka-rr', 'prod-jamon-80g', null, 'EDK-55201', 'listed', 6.95, 'direct_sale', 3.0, 'Feinkost-Sortiment EDEKA Moers'],
      ['cpm-07', 'cli-edeka-rr', 'prod-manchego-6m', null, 'EDK-55218', 'listed', 3.95, 'direct_sale', 3.0, 'Käsetheke EDEKA Rhein-Ruhr'],
      ['cpm-13', 'cli-edeka-rr', 'prod-discefa-pulpo', null, 'EDK-90411', 'listed', 8.85, 'commission', 5.0, 'Fisch- & Feinkosttheke EDEKA Rhein-Ruhr'],
      // ALDI SÜD Dienstleistungs-SE
      ['cpm-08', 'cli-aldi-sued', 'prod-goikoa-chorizo', null, 'ALDI-Q1-09', 'offered', 2.60, 'direct_sale', 3.0, 'Angeboten für Q1 Spanische Woche'],
      ['cpm-14', 'cli-aldi-sued', 'prod-evoo-500', null, 'ALDI-Q1-01', 'listed', 5.95, 'direct_sale', 2.5, 'Aktionsware Q1 Spanische Woche (45 Paletten)'],
      ['cpm-15', 'cli-aldi-sued', 'prod-evoo-bio', null, 'ALDI-BIO-02', 'offered', 6.85, 'direct_sale', 2.5, 'Bio-Olivenöl Listungsangebot ALDI SÜD'],
      ['cpm-16', 'cli-aldi-sued', 'prod-discefa-pulpo', null, 'ALDI-SEA-04', 'offered', 8.55, 'commission', 4.5, 'Pulpo-Aktionsware Kühlregal'],
      // EDEKA Südbayern
      ['cpm-17', 'cli-edeka-sb', 'prod-jamon-80g', null, 'EDK-SB-101', 'listed', 6.90, 'direct_sale', 3.0, 'Feinkost-Sortiment EDEKA Gaimersheim'],
      ['cpm-18', 'cli-edeka-sb', 'prod-manchego-6m', null, 'EDK-SB-104', 'listed', 3.90, 'direct_sale', 3.0, 'Käse-Bedientheke & SB EDEKA Südbayern'],
      ['cpm-19', 'cli-edeka-sb', 'prod-rioja-crianza', null, 'EDK-SB-209', 'listed', 5.80, 'direct_sale', 3.0, 'Weinregal Spanien EDEKA Südbayern'],
      ['cpm-20', 'cli-edeka-sb', 'prod-goikoa-chorizo', null, 'EDK-SB-315', 'listed', 2.75, 'direct_sale', 3.5, 'Sommer-Grillaktion & Tapas-Sortiment'],
      // METRO Deutschland GmbH
      ['cpm-21', 'cli-metro', 'prod-jamon-80g', null, 'MTR-88101', 'listed', 6.75, 'direct_sale', 3.0, 'HoReCa & Gastronomie-Sortiment METRO'],
      ['cpm-22', 'cli-metro', 'prod-discefa-pulpo', null, 'MTR-88240', 'listed', 8.65, 'commission', 5.0, 'METRO Fischabteilung — Discefa Pulpo'],
      ['cpm-23', 'cli-metro', 'prod-evoo-500', null, 'MTR-41022', 'listed', 5.95, 'direct_sale', 2.8, 'Gastronomie-Olivenöl METRO Marl'],
      ['cpm-24', 'cli-metro', 'prod-manchego-6m', null, 'MTR-52019', 'listed', 3.85, 'direct_sale', 3.0, 'Käse-Großhandel METRO'],
      // FrischeParadies GmbH
      ['cpm-25', 'cli-frische', 'prod-discefa-pulpo', null, 'FP-SEA-012', 'listed', 9.10, 'commission', 5.5, 'Premium-Frischehub München (wöchentlich)'],
      ['cpm-26', 'cli-frische', 'prod-aguinaga-krissia', null, 'FP-SEA-018', 'listed', 2.95, 'commission', 4.5, 'Feinkost-Convenience FrischeParadies'],
      ['cpm-27', 'cli-frische', 'prod-jamon-80g', null, 'FP-IBR-003', 'listed', 7.10, 'direct_sale', 3.5, 'Delikatessen-Theke München'],
      ['cpm-28', 'cli-frische', 'prod-manchego-6m', null, 'FP-CHS-007', 'listed', 4.05, 'direct_sale', 3.5, 'D.O.P. Käse-Spezialitäten'],
      // Alnatura Produktions- und Handels GmbH
      ['cpm-29', 'cli-alnatura', 'prod-evoo-bio', null, 'ALN-BIO-501', 'listed', 7.05, 'direct_sale', 3.0, 'EU-Bio Picual Olivenöl — Verteilzentrum Lorsch'],
      ['cpm-30', 'cli-alnatura', 'prod-manchego-6m', null, 'ALN-CHS-204', 'offered', 4.10, 'direct_sale', 3.0, 'Musterprüfung Bio-Schafskäse'],
      ['cpm-31', 'cli-alnatura', 'prod-discefa-pulpo', null, 'ALN-MSC-108', 'offered', 9.05, 'commission', 5.0, 'MSC-zertifizierter Pulpo für Kühltheke'],
    ];
    for (const row of seedMappings) {
      insCpm.run(...row);
    }

    // Seed official Rodriguez Group Warengruppen from https://rodriguez-group.de/warengruppen/
    const catCount = this.db.prepare('SELECT COUNT(*) as c FROM product_categories').get();
    if (!catCount || catCount.c === 0) {
      const insCat = this.db.prepare(`
        INSERT INTO product_categories (
          id, slug, name_de, name_es, subcategories_de, subcategories_es,
          description_de, description_es, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const officialCats = [
        [
          'cat-fleisch', 'fleischprodukte',
          'Fleischprodukte', 'Productos Cárnicos',
          'SB Wurst, Frischfleisch (Duroc & Ibérico)', 'Embutidos libre servicio, Carne fresca (Duroc e Ibérico)',
          'Authentisch im Geschmack, aromatisch und unverwechselbar.',
          'Auténtico sabor español, aromático e inconfundible.', 1,
        ],
        [
          'cat-fisch', 'fisch-meeresfruechte',
          'Fisch & Meeresfrüchte', 'Pescados y Mariscos',
          'Pulpo, Lachs, Muscheln, Gambas & Gambas-Spieße, Tapas & Meeresfrüchte-Salate, Sonstige Fischprodukte',
          'Pulpo, Salmón, Mejillones, Gambas y brochetas, Tapas y ensaladas de marisco, Otros pescados',
          'Perfekt für Tapas, Vorspeisen oder raffinierte Gerichte.',
          'Perfecto para tapas, entrantes o platos refinados.', 2,
        ],
        [
          'cat-bio', 'bio-produkte',
          'Bio-Produkte', 'Productos Bio',
          'Bio-Guacamole, Bio-Meersalz, Bio-Muscheln', 'Guacamole Bio, Sal marina Bio, Mejillones Bio',
          'Spanische Tradition mit nachhaltiger Herstellung.',
          'Tradición española con producción sostenible.', 3,
        ],
        [
          'cat-eigenmarken', 'eigenmarken',
          'Eigenmarken im Handel', 'Marcas Propias',
          'Fisch, Fleisch, SB Wurst, Eiswürfel, Gewürze', 'Pescado, Carne, Embutidos, Hielo, Especias',
          'Qualität, Vielfalt und ein ausgezeichnetes Preis-Leistungs-Verhältnis.',
          'Calidad, variedad y excelente relación calidad-precio para retail.', 4,
        ],
        [
          'cat-tk', 'tiefkuehlprodukte',
          'Tiefkühlprodukte', 'Productos Congelados',
          'Eiswürfel, TK Fleisch, TK Fisch, TK Spanische Kroketten', 'Cubitos de hielo, Carne congelada, Pescado congelado, Croquetas españolas',
          'Breite Auswahl an TK-Produkten in bester Qualität.',
          'Amplia selección de productos congelados de máxima calidad.', 5,
        ],
        [
          'cat-snacks', 'snacks',
          'Snacks', 'Snacks y Tapas',
          'Datteln, Fleisch-Snacks, Tapas, Brotaufstriche, Selbsterhitzende Dosen',
          'Dátiles, Snacks cárnicos, Tapas, Cremas untables, Latas autocalentables',
          'Genuss für unterwegs oder zwischendurch.',
          'Disfrute para llevar o entre horas.', 6,
        ],
      ];
      for (const c of officialCats) insCat.run(...c);

      // Map existing seeded products onto the official Warengruppen
      this.db.prepare("UPDATE products SET category = 'Fleischprodukte' WHERE category = 'Cured Meats & Jamón'").run();
      this.db.prepare("UPDATE products SET category = 'Fisch & Meeresfrüchte' WHERE category = 'Seafood & Conservas'").run();
      this.db.prepare("UPDATE products SET category = 'Bio-Produkte' WHERE name LIKE '%Bio%' OR name LIKE '%Organic%'").run();
      this.db.prepare("UPDATE products SET category = 'Snacks' WHERE category IN ('Cheese & Dairy', 'Olive Oil & Vinegar', 'Fresh Produce & Citrus', 'Wines & Beverages')").run();
    }

    // Seed Producer-Level Warengruppen (each producer's own categories)
    const pcatCount = this.db.prepare('SELECT COUNT(*) as c FROM provider_categories').get();
    if (!pcatCount || pcatCount.c === 0) {
      const insPCat = this.db.prepare(`
        INSERT OR IGNORE INTO provider_categories (
          id, provider_id, name_de, name_es, global_category_id, description, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const seedPCats = [
        ['pcat-disc-1', 'prov-discefa', 'Pulpo Gegart (Chilled)', 'Pulpo Cocido Refrigerado', 'cat-fisch', 'Gegarte Pulpo-Tentakel & Scheiben 0–4°C für LEH', 1],
        ['pcat-disc-2', 'prov-discefa', 'Pulpo Tiefgekühlt (TK)', 'Pulpo Congelado', 'cat-tk', 'Ganze Kraken & Tentakel -18°C für Großhandel & Retail', 2],
        ['pcat-disc-3', 'prov-discefa', 'Eigenmarken Pulpo (DE/PL/BG)', 'Marca Propia Pulpo', 'cat-eigenmarken', 'Kundenspezifische Private-Label-Linien', 3],
        ['pcat-goi-1', 'prov-goikoa', 'Chorizo & Fuet SB', 'Chorizo y Fuet Libre Servicio', 'cat-fleisch', 'Geschnittene SB-Wurst für das deutsche Kühlregal', 1],
        ['pcat-goi-2', 'prov-goikoa', 'Tapas-Snacks & Platten', 'Tablas de Tapas y Snacks', 'cat-snacks', 'Snack-Formate & Aktionsware', 2],
        ['pcat-agu-1', 'prov-aguinaga', 'Krissia Surimi', 'Krissia Surimi', 'cat-fisch', 'Gekühlte Surimi-Sticks & Convenience', 1],
        ['pcat-agu-2', 'prov-aguinaga', 'La Gula del Norte & Pintxos', 'La Gula del Norte y Pintxos', 'cat-fisch', 'Spanische Seafood-Spezialitäten', 2],
        ['pcat-jaen-1', 'prov-jaen', 'AOVE Picual D.O.P.', 'AOVE Picual D.O.P.', 'cat-snacks', 'Natives Olivenöl Extra in 500ml/750ml Retail-Flaschen', 1],
        ['pcat-jaen-2', 'prov-jaen', 'Bio Olivenöl', 'Aceite Ecológico Bio', 'cat-bio', 'EU-Bio zertifiziertes Olivenöl', 2],
        ['pcat-guij-1', 'prov-guijuelo', 'Jamón Ibérico Bellota & Cebo', 'Jamón Ibérico Bellota y Cebo', 'cat-fleisch', '80g MAP-Loncheado & ganze Schinkenkeulen', 1],
      ];
      for (const pc of seedPCats) insPCat.run(...pc);

      this.db.prepare("UPDATE products SET provider_category_id = 'pcat-disc-1' WHERE id = 'prod-discefa-pulpo'").run();
      this.db.prepare("UPDATE products SET provider_category_id = 'pcat-goi-1' WHERE id = 'prod-goikoa-chorizo'").run();
      this.db.prepare("UPDATE products SET provider_category_id = 'pcat-agu-1' WHERE id = 'prod-aguinaga-krissia'").run();
      this.db.prepare("UPDATE products SET provider_category_id = 'pcat-jaen-1' WHERE id = 'prod-evoo-500'").run();
      this.db.prepare("UPDATE products SET provider_category_id = 'pcat-jaen-2' WHERE id = 'prod-evoo-bio'").run();
      this.db.prepare("UPDATE products SET provider_category_id = 'pcat-guij-1' WHERE id = 'prod-jamon-80g'").run();
    }

    // Seed initial audit entry if empty
    const audCount = this.db.prepare('SELECT COUNT(*) as c FROM audit_logs').get();
    if (!audCount || audCount.c === 0) {
      this.logAudit(
        {
          id: 'usr-manuel',
          email: 'manuel@rodriguez-group.de',
          full_name: 'Manuel Rodríguez',
          role: 'admin',
          preferred_language: 'de',
          permissions: ROLE_DEFAULT_PERMISSIONS.admin,
        },
        'system',
        'phase-1',
        'create',
        'Phase 1 aktiviert: Benutzerrechte (Manuel, Nadine, Sascha, Ignacio), Audit-Log & Duales Geschäftsmodell.',
      );
    }
  }

  private seedIfEmpty() {
    const row = this.db.prepare('SELECT COUNT(*) as c FROM clients').get();
    if (row && row.c > 0) return;

    this.db.exec('BEGIN TRANSACTION;');
    try {
      const insertClient = this.db.prepare(`
        INSERT INTO clients (
          id, name, parent_group, client_type, lifecycle_stage, gln_code, edi_enabled,
          city, country, delivery_dc, contact_name, contact_role, contact_email, contact_phone,
          account_manager, payment_terms, rebate_pct, min_shelf_life_pct, credit_limit_eur,
          annual_potential_eur, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Germany', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const clients = [
        ['cli-edeka-rr', 'EDEKA Rhein-Ruhr', 'EDEKA Zentrale', 'supermarket_chain', 'key_account', '4311501000002', 1, 'Moers', 'EDEKA Lager Moers (Tor 14-22)', 'Markus Weber', 'Senior Category Manager Feinkost', 'm.weber@edeka-rr.de', '+49 2841 209410', 'Sascha Richter', '30 days net', 4.5, 75, 850000, 2400000, 'Strict Fixtermin slot booking via Cargoclix. Requires IFS Food & GS1-128 pallet SSCC labels.'],
        ['cli-edeka-sb', 'EDEKA Südbayern', 'EDEKA Zentrale', 'supermarket_chain', 'active', '4311501000088', 1, 'Gaimersheim', 'EDEKA Logistikzentrum Gaimersheim', 'Sabine Huber', 'Einkauf Mediterrane Spezialitäten', 's.huber@edeka-suedbayern.de', '+49 8458 62190', 'Sascha Richter', '30 days net', 4.0, 75, 600000, 1450000, 'Strong seasonal demand for Jamón Ibérico & Manchego in Q4 and summer grill promotions.'],
        ['cli-rewe-west', 'REWE Group Region West', 'REWE Group', 'supermarket_chain', 'key_account', '4388844000005', 1, 'Hürth', 'REWE Lager Dortmund-Asseln', 'Thomas Klein', 'Category Buyer Import & Wein', 'thomas.klein@rewe-group.com', '+49 221 1495520', 'Sascha Richter', '45 days net', 5.0, 80, 950000, 2850000, 'Requires 80% minimum Restlaufzeit on chilled charcuterie. Weekly EDI DESADV/INVOIC.'],
        ['cli-aldi-sued', 'ALDI SÜD Dienstleistungs-SE', 'ALDI SÜD', 'discounter', 'listing_negotiation', '4061458000001', 1, 'Mülheim an der Ruhr', 'ALDI Zentrallager Dormagen', 'Dr. Katrin Richter', 'Global Sourcing Director Iberia', 'k.richter@aldi-sued.de', '+49 208 9927100', 'Ignacio Navarro', '30 days net', 2.5, 80, 1200000, 4200000, 'Aktionsware tender for Q1 Spanish Week (Spanische Woche): 45 pallets EVOO + 20 pallets Gazpacho.'],
        ['cli-kaufland', 'Kaufland Warenhandel GmbH', 'Schwarz Gruppe', 'hypermarket', 'active', '4337185000009', 1, 'Neckarsulm', 'Kaufland Logistik Möckmühl', 'Stefan Becker', 'Einkaufsleiter Konserven & Öle', 's.becker@kaufland.de', '+49 7132 943810', 'Ignacio Navarro', '45 days net', 4.8, 75, 700000, 1900000, 'High pallet volume; prefers Euro-pallet exchange (Palettentausch).'],
        ['cli-metro', 'METRO Deutschland GmbH', 'METRO AG', 'cash_and_carry', 'active', '4337182000008', 1, 'Düsseldorf', 'METRO Logistics Marl', 'Andreas Vogt', 'HoReCa Sourcing Manager', 'andreas.vogt@metro.de', '+49 211 9694400', 'Ignacio Navarro', '30 days net', 3.5, 70, 500000, 1150000, 'Buys foodservice bulk formats (5L EVOO tins, whole Jamón legs, 3kg Manchego wheels).'],
        ['cli-frische', 'FrischeParadies GmbH', 'Transgourmet', 'specialty_wholesale', 'active', '4025515000004', 0, 'München', 'FrischeParadies Frischehub München', 'Julia Lindner', 'Feinkost & Frische Einkauf', 'j.lindner@frischeparadies.de', '+49 89 720190', 'Manuel Rodríguez', '14 days 2% Skonto', 2.0, 75, 250000, 680000, 'Premium gastronomy & delicatessen focus. Orders chilled Galicia seafood & D.O.P. cheeses weekly.'],
        ['cli-alnatura', 'Alnatura Produktions- und Handels GmbH', 'Alnatura', 'organic_chain', 'qualified', '4104420000007', 1, 'Darmstadt', 'Alnatura Verteilzentrum Lorsch', 'Miriam Scholz', 'Bio-Sortimentsmanagement', 'm.scholz@alnatura.de', '+49 6151 35660', 'Sascha Richter', '30 days net', 3.0, 75, 300000, 820000, 'Requires EU-Bio & Demeter certification. Reviewing Bio Picual EVOO and Bio Valencia Oranges.']
      ];
      for (const c of clients) insertClient.run(...c);

      const insertProv = this.db.prepare(`
        INSERT INTO providers (
          id, name, region, country, tax_id, specialty, certifications, cert_expiry_date,
          incoterms, lead_time_days, moq_pallets, temp_capability, payment_terms,
          contact_name, contact_email, contact_phone, quality_rating, status, notes
        ) VALUES (?, ?, ?, 'Spain', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const providers = [
        ['prov-jaen', 'Aceites Sierra Mágina S.A.', 'Andalucía (Jaén)', 'ES-A23104892', 'Extra Virgin Olive Oil (Picual & Bio)', 'IFS Food v8, EU-Bio, D.O.P. Sierra Mágina', '2027-06-30', 'FCA', 5, 4, 'ambient', '30 days net', 'Antonio Morales', 'export@sierramagina.es', '+34 953 241890', 4.9, 'active', 'Primary EVOO partner. Direct bottling with German-language back labels.'],
        ['prov-guijuelo', 'Jamones Ibéricos de Guijuelo S.L.', 'Castilla y León (Salamanca)', 'ES-B37412095', 'Jamón Ibérico de Bellota & Cebo, Chorizo', 'IFS Food v8, BRCGS, D.O.P. Guijuelo', '2027-03-15', 'EXW', 6, 2, 'chilled', '45 days net', 'Javier Sánchez', 'jsanchez@ibericosguijuelo.es', '+34 923 581120', 4.8, 'active', 'Pre-sliced MAP 80g retail packs + whole legs for METRO HoReCa.'],
        ['prov-mancha', 'Queserías Artesanas Manchegas S.A.', 'Castilla-La Mancha (Toledo)', 'ES-A45098311', 'D.O.P. Queso Manchego (Curado & Añejo)', 'IFS Food v8, D.O.P. Manchego, EU-Bio', '2027-05-20', 'FCA', 6, 2, 'chilled', '30 days net', 'María Gómez', 'export@quesosmanchegos.es', '+34 925 331045', 4.7, 'active', '200g retail wedges with EAN-13 German labels + 3kg foodservice wheels.'],
        ['prov-rioja', 'Bodegas Marqués del Ebro S.A.', 'La Rioja (Haro)', 'ES-A26019442', 'D.O.Ca. Rioja Crianza, Reserva & Albariño', 'IFS Food v8, D.O.Ca. Rioja, Vegan', '2027-09-01', 'EXW', 7, 6, 'controlled', '60 days net', 'Fernando Ruiz', 'fruiz@marquesdelebro.es', '+34 941 310290', 4.9, 'active', 'Handles German excise/EMCS documentation seamlessly.'],
        ['prov-galicia', 'Conservas Rías Baixas S.L.', 'Galicia (Pontevedra)', 'ES-B36881204', 'Gourmet Canned Mussels, Octopus, Ventresca', 'IFS Food v8, MSC, D.O.P. Mexillón de Galicia', '2027-02-10', 'FCA', 8, 3, 'ambient', '30 days net', 'Lucía Fernández', 'lfernandez@riasbaixasconservas.es', '+34 986 502311', 4.6, 'active', 'IFS renewal audit scheduled for Jan 2027.'],
        ['prov-levante', 'Cítricos y Huerta del Levante Coop.', 'Comunidad Valenciana (Valencia)', 'ES-F46129088', 'Fresh Oranges, Clementines, Gazpacho', 'GLOBALG.A.P., IFS Food v8, EU-Bio', '2027-08-15', 'CPT', 3, 8, 'chilled', '14 days net', 'Vicente Navarro', 'export@citricoslevante.es', '+34 962 410900', 4.5, 'active', 'Fast reefer transit (48h Valencia → Munich/Düsseldorf). Strict cold chain 4-6°C.']
      ];
      for (const p of providers) insertProv.run(...p);

      const insertProd = this.db.prepare(`
        INSERT INTO products (
          id, provider_id, sku, gtin, name, spanish_name, category, origin_do,
          storage_regime, temp_range, shelf_life_days, units_per_case, cases_per_pallet,
          unit_weight_kg, exw_cost_eur, freight_cost_eur, wholesale_price_eur,
          allergens, certifications
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const products = [
        ['prod-evoo-500', 'prov-jaen', 'RG-OIL-001', '8412345001014', 'Extra Virgin Olive Oil Picual 500ml', 'AOVE Picual D.O.P. Sierra Mágina 500ml', 'Olive Oil & Vinegar', 'D.O.P. Sierra Mágina', 'ambient', '15-22°C', 540, 12, 75, 0.5, 4.45, 0.28, 6.20, 'None', 'IFS Food, D.O.P.'],
        ['prod-evoo-bio', 'prov-jaen', 'RG-OIL-002', '8412345001021', 'Organic Extra Virgin Olive Oil 500ml (Bio)', 'AOVE Ecológico Picual 500ml', 'Olive Oil & Vinegar', 'Andalucía', 'ambient', '15-22°C', 540, 12, 75, 0.5, 5.10, 0.28, 7.15, 'None', 'IFS Food, EU-Bio'],
        ['prod-jamon-80g', 'prov-guijuelo', 'RG-MEAT-001', '8412345002011', 'Jamón Ibérico de Bellota Sliced 80g', 'Jamón Ibérico de Bellota Loncheado 80g', 'Cured Meats & Jamón', 'D.O.P. Guijuelo', 'chilled', '2-7°C', 120, 20, 96, 0.08, 4.85, 0.22, 6.95, 'None', 'IFS Food, D.O.P.'],
        ['prod-manchego-6m', 'prov-mancha', 'RG-CHS-001', '8412345003018', 'Manchego D.O.P. Curado 6M Wedge 200g', 'Queso Manchego Curado Cuña 200g', 'Cheese & Dairy', 'D.O.P. La Mancha', 'chilled', '2-7°C', 180, 14, 90, 0.2, 2.65, 0.20, 3.95, 'Milk (Sheep)', 'IFS Food, D.O.P.'],
        ['prod-rioja-crianza', 'prov-rioja', 'RG-WIN-001', '8412345004015', 'Rioja Crianza D.O.Ca. 750ml', 'Vino Tinto Rioja Crianza 750ml', 'Wines & Beverages', 'D.O.Ca. Rioja', 'controlled', '12-16°C', 1825, 6, 95, 1.25, 3.90, 0.35, 5.85, 'Sulfites', 'IFS Food, D.O.Ca.']
      ];
      for (const p of products) insertProd.run(...p);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }
}
