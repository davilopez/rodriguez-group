import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as crypto from 'node:crypto';

// Node 22.5+ and Node 26+ include built-in node:sqlite (zero native compilation on ARM64 Alpine)
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { DatabaseSync } = require('node:sqlite');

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
    this.seedIfEmpty();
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

  private initSchema() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'account_manager',
        preferred_language TEXT NOT NULL DEFAULT 'es' CHECK (preferred_language IN ('es', 'de')),
        password_hash TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS sessions (
        token TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        expires_at TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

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

      CREATE TABLE IF NOT EXISTS client_activities (
        id TEXT PRIMARY KEY,
        client_id TEXT NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
        activity_type TEXT NOT NULL DEFAULT 'note',
        summary TEXT NOT NULL,
        author TEXT NOT NULL DEFAULT 'Carlos Rodríguez',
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

  private seedUsersIfEmpty() {
    const row = this.db.prepare('SELECT COUNT(*) as c FROM users').get();
    if (row && row.c > 0) return;

    const insertUser = this.db.prepare(`
      INSERT INTO users (id, email, full_name, role, preferred_language, password_hash)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    const demoPass = this.hashPassword('rodriguez2026');
    insertUser.run('usr-elena', 'elena@rodriguez-group.de', 'Elena Rodríguez', 'Managing Director', 'es', demoPass);
    insertUser.run('usr-lukas', 'lukas@rodriguez-group.de', 'Lukas Brandt', 'Key Account Manager DACH', 'de', demoPass);
    insertUser.run('usr-carlos', 'carlos@rodriguez-group.de', 'Carlos Rodríguez', 'Export & Sourcing Director', 'es', demoPass);
  }

  private seedIfEmpty() {
    this.seedUsersIfEmpty();
    const row = this.db.prepare('SELECT COUNT(*) as c FROM clients').get();
    if (row && row.c > 0) return;

    this.db.exec('BEGIN TRANSACTION;');
    try {
      // 1. Clients (German Supermarket Chains & Food Retailers)
      const insertClient = this.db.prepare(`
        INSERT INTO clients (
          id, name, parent_group, client_type, lifecycle_stage, gln_code, edi_enabled,
          city, country, delivery_dc, contact_name, contact_role, contact_email, contact_phone,
          account_manager, payment_terms, rebate_pct, min_shelf_life_pct, credit_limit_eur,
          annual_potential_eur, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Germany', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const clients = [
        ['cli-edeka-rr', 'EDEKA Rhein-Ruhr', 'EDEKA Zentrale', 'supermarket_chain', 'key_account', '4311501000002', 1, 'Moers', 'EDEKA Lager Moers (Tor 14-22)', 'Markus Weber', 'Senior Category Manager Feinkost', 'm.weber@edeka-rr.de', '+49 2841 209410', 'Elena Rodríguez', '30 days net', 4.5, 75, 850000, 2400000, 'Strict Fixtermin slot booking via Cargoclix. Requires IFS Food & GS1-128 pallet SSCC labels.'],
        ['cli-edeka-sb', 'EDEKA Südbayern', 'EDEKA Zentrale', 'supermarket_chain', 'active', '4311501000088', 1, 'Gaimersheim', 'EDEKA Logistikzentrum Gaimersheim', 'Sabine Huber', 'Einkauf Mediterrane Spezialitäten', 's.huber@edeka-suedbayern.de', '+49 8458 62190', 'Elena Rodríguez', '30 days net', 4.0, 75, 600000, 1450000, 'Strong seasonal demand for Jamón Ibérico & Manchego in Q4 and summer grill promotions.'],
        ['cli-rewe-west', 'REWE Group Region West', 'REWE Group', 'supermarket_chain', 'key_account', '4388844000005', 1, 'Hürth', 'REWE Lager Dortmund-Asseln', 'Thomas Klein', 'Category Buyer Import & Wein', 'thomas.klein@rewe-group.com', '+49 221 1495520', 'Lukas Brandt', '45 days net', 5.0, 80, 950000, 2850000, 'Requires 80% minimum Restlaufzeit on chilled charcuterie. Weekly EDI DESADV/INVOIC.'],
        ['cli-aldi-sued', 'ALDI SÜD Dienstleistungs-SE', 'ALDI SÜD', 'discounter', 'listing_negotiation', '4061458000001', 1, 'Mülheim an der Ruhr', 'ALDI Zentrallager Dormagen', 'Dr. Katrin Richter', 'Global Sourcing Director Iberia', 'k.richter@aldi-sued.de', '+49 208 9927100', 'Carlos Rodríguez', '30 days net', 2.5, 80, 1200000, 4200000, 'Aktionsware tender for Q1 Spanish Week (Spanische Woche): 45 pallets EVOO + 20 pallets Gazpacho.'],
        ['cli-kaufland', 'Kaufland Warenhandel GmbH', 'Schwarz Gruppe', 'hypermarket', 'active', '4337185000009', 1, 'Neckarsulm', 'Kaufland Logistik Möckmühl', 'Stefan Becker', 'Einkaufsleiter Konserven & Öle', 's.becker@kaufland.de', '+49 7132 943810', 'Lukas Brandt', '45 days net', 4.8, 75, 700000, 1900000, 'High pallet volume; prefers Euro-pallet exchange (Palettentausch).'],
        ['cli-metro', 'METRO Deutschland GmbH', 'METRO AG', 'cash_and_carry', 'active', '4337182000008', 1, 'Düsseldorf', 'METRO Logistics Marl', 'Andreas Vogt', 'HoReCa Sourcing Manager', 'andreas.vogt@metro.de', '+49 211 9694400', 'Elena Rodríguez', '30 days net', 3.5, 70, 500000, 1150000, 'Buys foodservice bulk formats (5L EVOO tins, whole Jamón legs, 3kg Manchego wheels).'],
        ['cli-frische', 'FrischeParadies GmbH', 'Transgourmet', 'specialty_wholesale', 'active', '4025515000004', 0, 'München', 'FrischeParadies Frischehub München', 'Julia Lindner', 'Feinkost & Frische Einkauf', 'j.lindner@frischeparadies.de', '+49 89 720190', 'Carlos Rodríguez', '14 days 2% Skonto', 2.0, 75, 250000, 680000, 'Premium gastronomy & delicatessen focus. Orders chilled Galicia seafood & D.O.P. cheeses weekly.'],
        ['cli-alnatura', 'Alnatura Produktions- und Handels GmbH', 'Alnatura', 'organic_chain', 'qualified', '4104420000007', 1, 'Darmstadt', 'Alnatura Verteilzentrum Lorsch', 'Miriam Scholz', 'Bio-Sortimentsmanagement', 'm.scholz@alnatura.de', '+49 6151 35660', 'Elena Rodríguez', '30 days net', 3.0, 75, 300000, 820000, 'Requires EU-Bio & Demeter certification. Reviewing Bio Picual EVOO and Bio Valencia Oranges.']
      ];
      for (const c of clients) insertClient.run(...c);

      // Client Activities
      const insertAct = this.db.prepare(`
        INSERT INTO client_activities (id, client_id, activity_type, summary, author, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      insertAct.run('act-1', 'cli-edeka-rr', 'meeting', 'Annual listing review (Jahresgespräch) completed: +12% volume commitment on Jamón Ibérico and Picual EVOO.', 'Elena Rodríguez', '2026-12-18 10:30:00');
      insertAct.run('act-2', 'cli-aldi-sued', 'tender', 'Submitted final DDP landed-cost quote for Q1 Spanische Woche promotion (65 pallets total).', 'Carlos Rodríguez', '2026-12-22 15:10:00');
      insertAct.run('act-3', 'cli-rewe-west', 'compliance', 'Updated IFS Food v8 certificates for Guijuelo and Jaén producers in REWE supplier portal.', 'Lukas Brandt', '2026-12-27 09:45:00');
      insertAct.run('act-4', 'cli-alnatura', 'sample', 'Dispatched chilled sample box of Bio Picual EVOO 500ml & Bio Manchego 6M to Darmstadt QA lab.', 'Elena Rodríguez', '2026-12-28 14:20:00');

      // 2. Spanish Providers / Producers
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

      // 3. Products (Offered by Providers)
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
        ['prod-evoo-5l', 'prov-jaen', 'RG-OIL-003', '8412345001038', 'Extra Virgin Olive Oil 5L HoReCa Tin', 'AOVE Lata 5L Hostelería', 'Olive Oil & Vinegar', 'Jaén', 'ambient', '15-22°C', 540, 4, 48, 4.6, 33.50, 1.45, 44.90, 'None', 'IFS Food'],
        ['prod-jamon-80g', 'prov-guijuelo', 'RG-MEAT-001', '8412345002011', 'Jamón Ibérico de Bellota Sliced 80g', 'Jamón Ibérico de Bellota Loncheado 80g', 'Cured Meats & Jamón', 'D.O.P. Guijuelo', 'chilled', '2-7°C', 120, 20, 96, 0.08, 4.85, 0.22, 6.95, 'None', 'IFS Food, D.O.P.'],
        ['prod-chorizo-150', 'prov-guijuelo', 'RG-MEAT-002', '8412345002028', 'Chorizo Ibérico Cular Sliced 150g', 'Chorizo Ibérico Loncheado 150g', 'Cured Meats & Jamón', 'Salamanca', 'chilled', '2-7°C', 150, 16, 84, 0.15, 2.30, 0.18, 3.45, 'None', 'IFS Food'],
        ['prod-jamon-leg', 'prov-guijuelo', 'RG-MEAT-003', '8412345002035', 'Whole Jamón Ibérico Cebo de Campo (~8kg)', 'Jamón Ibérico Pieza Entera 8kg', 'Cured Meats & Jamón', 'D.O.P. Guijuelo', 'ambient', '14-20°C', 365, 1, 40, 8.0, 168.00, 6.50, 229.00, 'None', 'IFS Food, D.O.P.'],
        ['prod-manchego-6m', 'prov-mancha', 'RG-CHS-001', '8412345003018', 'Manchego D.O.P. Curado 6M Wedge 200g', 'Queso Manchego Curado Cuña 200g', 'Cheese & Dairy', 'D.O.P. La Mancha', 'chilled', '2-7°C', 180, 14, 90, 0.2, 2.65, 0.20, 3.95, 'Milk (Sheep)', 'IFS Food, D.O.P.'],
        ['prod-manchego-12m', 'prov-mancha', 'RG-CHS-002', '8412345003025', 'Manchego D.O.P. Añejo 12M Wedge 200g', 'Queso Manchego Añejo 12M 200g', 'Cheese & Dairy', 'D.O.P. La Mancha', 'chilled', '2-7°C', 210, 14, 90, 0.2, 3.35, 0.20, 4.90, 'Milk (Sheep)', 'IFS Food, D.O.P.'],
        ['prod-rioja-crianza', 'prov-rioja', 'RG-WIN-001', '8412345004015', 'Rioja Crianza D.O.Ca. 750ml', 'Vino Tinto Rioja Crianza 750ml', 'Wines & Beverages', 'D.O.Ca. Rioja', 'controlled', '12-16°C', 1825, 6, 95, 1.25, 3.90, 0.35, 5.85, 'Sulfites', 'IFS Food, D.O.Ca.'],
        ['prod-rioja-reserva', 'prov-rioja', 'RG-WIN-002', '8412345004022', 'Rioja Reserva D.O.Ca. 750ml', 'Vino Tinto Rioja Reserva 750ml', 'Wines & Beverages', 'D.O.Ca. Rioja', 'controlled', '12-16°C', 2555, 6, 95, 1.3, 6.20, 0.35, 9.10, 'Sulfites', 'IFS Food, D.O.Ca.'],
        ['prod-mussels', 'prov-galicia', 'RG-CON-001', '8412345005012', 'Galician Mussels in Escabeche 115g', 'Mejillones de Galicia en Escabeche 8/10', 'Seafood & Conservas', 'D.O.P. Galicia', 'ambient', '10-25°C', 1095, 24, 100, 0.115, 1.95, 0.12, 2.95, 'Molluscs', 'IFS Food, D.O.P.'],
        ['prod-octopus', 'prov-galicia', 'RG-CON-002', '8412345005029', 'Octopus in Olive Oil 115g', 'Pulpo en Aceite de Oliva 115g', 'Seafood & Conservas', 'Galicia', 'ambient', '10-25°C', 1095, 24, 100, 0.115, 4.10, 0.12, 5.95, 'Molluscs', 'IFS Food, MSC'],
        ['prod-gazpacho', 'prov-levante', 'RG-FRS-001', '8412345006019', 'Fresh Gazpacho Andaluz 1L PET', 'Gazpacho Fresco Tradicional 1L', 'Fresh Produce & Citrus', 'Valencia', 'chilled', '2-6°C', 45, 6, 80, 1.0, 1.45, 0.24, 2.35, 'None', 'IFS Food, Vegan'],
        ['prod-oranges', 'prov-levante', 'RG-FRS-002', '8412345006026', 'Bio Valencia Navel Oranges 2kg Net', 'Naranjas Ecológicas Valencia Malla 2kg', 'Fresh Produce & Citrus', 'Valencia', 'chilled', '4-8°C', 28, 6, 54, 2.0, 1.85, 0.35, 2.95, 'None', 'GLOBALG.A.P., EU-Bio']
      ];
      for (const p of products) insertProd.run(...p);

      // 4. FEFO Lots / Batches
      const insertLot = this.db.prepare(`
        INSERT INTO lots (
          id, lot_number, product_id, provider_id, production_date, bbd_date,
          initial_cases, available_cases, warehouse_location, temp_status, recorded_temp_c, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const lots = [
        ['lot-01', 'LOT-JAEN-261102', 'prod-evoo-500', 'prov-jaen', '2026-11-02', '2028-04-25', 600, 420, 'Düsseldorf Ambient DC (Aisle B4)', 'ok', 18.2, 'available', 'Fresh 2026/27 harvest'],
        ['lot-02', 'LOT-JAEN-261118', 'prod-evoo-bio', 'prov-jaen', '2026-11-18', '2028-05-11', 300, 240, 'Düsseldorf Ambient DC (Aisle B5)', 'ok', 18.0, 'available', 'EU-Bio cert #ES-ECO-001-AN'],
        ['lot-03', 'LOT-GUIJ-261125', 'prod-jamon-80g', 'prov-guijuelo', '2026-11-25', '2027-03-25', 400, 180, 'Hamburg Cold Hub (Chiller C2)', 'ok', 3.8, 'available', '82% remaining shelf life — EDEKA/REWE compliant'],
        ['lot-04', 'LOT-GUIJ-261001', 'prod-jamon-80g', 'prov-guijuelo', '2026-10-01', '2027-01-29', 300, 52, 'Hamburg Cold Hub (Chiller C2)', 'ok', 4.0, 'available', 'LOW SHELF LIFE (<30%): Route to METRO Cash & Carry promotion'],
        ['lot-05', 'LOT-MANC-261110', 'prod-manchego-6m', 'prov-mancha', '2026-11-10', '2027-05-09', 360, 210, 'Munich Fresh Cross-Dock (C1)', 'ok', 4.5, 'available', 'D.O.P. numbered casein labels verified'],
        ['lot-06', 'LOT-MANC-261201', 'prod-manchego-12m', 'prov-mancha', '2026-12-01', '2027-06-29', 220, 190, 'Munich Fresh Cross-Dock (C1)', 'ok', 4.4, 'available', 'Premium Añejo batch'],
        ['lot-07', 'LOT-RIOJ-260915', 'prod-rioja-crianza', 'prov-rioja', '2026-09-15', '2031-09-15', 760, 540, 'Düsseldorf Wine Vault (W1)', 'ok', 14.1, 'available', 'Vintage 2023 Crianza'],
        ['lot-08', 'LOT-GALI-261020', 'prod-mussels', 'prov-galicia', '2026-10-20', '2029-10-20', 500, 380, 'Düsseldorf Ambient DC (Aisle D2)', 'ok', 17.5, 'available', '8/10 pieces large caliber'],
        ['lot-09', 'LOT-LEVA-261215', 'prod-gazpacho', 'prov-levante', '2026-12-15', '2027-01-29', 480, 160, 'Hamburg Cold Hub (Chiller C4)', 'warning', 7.4, 'quarantine', 'Brief temp spike to 7.4°C on unload — QA lab hold pending release'],
        ['lot-10', 'LOT-LEVA-261224', 'prod-oranges', 'prov-levante', '2026-12-24', '2027-01-21', 324, 216, 'Munich Fresh Cross-Dock (C3)', 'ok', 5.2, 'available', 'Caliber 4/5 sweet navel oranges']
      ];
      for (const l of lots) insertLot.run(...l);

      // 5. Orders + Order Items
      const insertOrder = this.db.prepare(`
        INSERT INTO orders (
          id, order_number, edi_po_reference, client_id, status, incoterms,
          order_date, requested_delivery_date, delivery_dc, temp_regime,
          subtotal_eur, freight_eur, rebate_eur, total_eur, cost_total_eur,
          margin_eur, margin_pct, total_pallets,
          docs_cmr, docs_invoice, docs_packing_list, docs_sanitary, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const insertItem = this.db.prepare(`
        INSERT INTO order_items (
          id, order_id, product_id, lot_id, cases_qty, unit_price_eur, unit_cost_eur,
          line_total_eur, line_margin_eur, pallets
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      const seedOrder = (o: {
        id: string;
        order_number: string;
        edi_po_reference: string;
        client_id: string;
        status: string;
        incoterms: string;
        order_date: string;
        requested_delivery_date: string;
        delivery_dc: string;
        temp_regime: string;
        rebate_pct: number;
        freight_eur: number;
        docs_sanitary: number;
        notes: string;
        items: Array<{
          product_id: string;
          lot_id: string | null;
          cases_qty: number;
          units_per_case: number;
          cases_per_pallet: number;
          unit_price_eur: number;
          unit_cost_eur: number;
        }>;
      }) => {
        let subtotal = 0;
        let costTotal = 0;
        let pallets = 0;
        for (const it of o.items) {
          subtotal += it.cases_qty * it.units_per_case * it.unit_price_eur;
          costTotal += it.cases_qty * it.units_per_case * it.unit_cost_eur;
          pallets += it.cases_qty / it.cases_per_pallet;
        }
        const rebate = +(subtotal * (o.rebate_pct / 100)).toFixed(2);
        const total = +(subtotal - rebate).toFixed(2);
        const margin = +(total - costTotal - o.freight_eur).toFixed(2);
        const marginPct = total > 0 ? +((margin / total) * 100).toFixed(1) : 0;

        insertOrder.run(
          o.id, o.order_number, o.edi_po_reference, o.client_id, o.status, o.incoterms,
          o.order_date, o.requested_delivery_date, o.delivery_dc, o.temp_regime,
          +subtotal.toFixed(2), o.freight_eur, rebate, total, +costTotal.toFixed(2),
          margin, marginPct, +pallets.toFixed(1),
          1, 1, 1, o.docs_sanitary, o.notes
        );

        o.items.forEach((it, idx) => {
          const lineTotal = +(it.cases_qty * it.units_per_case * it.unit_price_eur).toFixed(2);
          const lineCost = +(it.cases_qty * it.units_per_case * it.unit_cost_eur).toFixed(2);
          insertItem.run(
            `${o.id}-it-${idx + 1}`,
            o.id,
            it.product_id,
            it.lot_id,
            it.cases_qty,
            it.unit_price_eur,
            it.unit_cost_eur,
            lineTotal,
            +(lineTotal - lineCost).toFixed(2),
            +(it.cases_qty / it.cases_per_pallet).toFixed(2)
          );
        });
      };

      seedOrder({
        id: 'ord-1001',
        order_number: 'RG-2026-1041',
        edi_po_reference: 'EDK-RR-884120',
        client_id: 'cli-edeka-rr',
        status: 'in_transit',
        incoterms: 'DDP',
        order_date: '2026-12-22',
        requested_delivery_date: '2026-12-31',
        delivery_dc: 'EDEKA Lager Moers (Tor 16)',
        temp_regime: 'chilled',
        rebate_pct: 4.5,
        freight_eur: 1450,
        docs_sanitary: 1,
        notes: 'New Year Feinkost replenishment. Cargoclix slot #CC-99218 at 06:30.',
        items: [
          { product_id: 'prod-jamon-80g', lot_id: 'lot-03', cases_qty: 120, units_per_case: 20, cases_per_pallet: 96, unit_price_eur: 6.95, unit_cost_eur: 5.07 },
          { product_id: 'prod-manchego-6m', lot_id: 'lot-05', cases_qty: 90, units_per_case: 14, cases_per_pallet: 90, unit_price_eur: 3.95, unit_cost_eur: 2.85 }
        ]
      });

      seedOrder({
        id: 'ord-1002',
        order_number: 'RG-2026-1042',
        edi_po_reference: 'REWE-W-551904',
        client_id: 'cli-rewe-west',
        status: 'confirmed',
        incoterms: 'DDP',
        order_date: '2026-12-26',
        requested_delivery_date: '2027-01-04',
        delivery_dc: 'REWE Lager Dortmund-Asseln',
        temp_regime: 'ambient',
        rebate_pct: 5.0,
        freight_eur: 1850,
        docs_sanitary: 0,
        notes: 'January Mediterranean feature end-caps.',
        items: [
          { product_id: 'prod-evoo-500', lot_id: 'lot-01', cases_qty: 225, units_per_case: 12, cases_per_pallet: 75, unit_price_eur: 6.20, unit_cost_eur: 4.73 },
          { product_id: 'prod-rioja-crianza', lot_id: 'lot-07', cases_qty: 190, units_per_case: 6, cases_per_pallet: 95, unit_price_eur: 5.85, unit_cost_eur: 4.25 }
        ]
      });

      seedOrder({
        id: 'ord-1003',
        order_number: 'RG-2026-1043',
        edi_po_reference: 'KFL-MCK-33019',
        client_id: 'cli-kaufland',
        status: 'picking',
        incoterms: 'DAP',
        order_date: '2026-12-27',
        requested_delivery_date: '2027-01-03',
        delivery_dc: 'Kaufland Logistik Möckmühl',
        temp_regime: 'ambient',
        rebate_pct: 4.8,
        freight_eur: 1620,
        docs_sanitary: 0,
        notes: 'Euro-pallet exchange required on delivery.',
        items: [
          { product_id: 'prod-mussels', lot_id: 'lot-08', cases_qty: 200, units_per_case: 24, cases_per_pallet: 100, unit_price_eur: 2.95, unit_cost_eur: 2.07 },
          { product_id: 'prod-evoo-500', lot_id: 'lot-01', cases_qty: 150, units_per_case: 12, cases_per_pallet: 75, unit_price_eur: 6.20, unit_cost_eur: 4.73 }
        ]
      });

      seedOrder({
        id: 'ord-1004',
        order_number: 'RG-2026-1044',
        edi_po_reference: 'MTR-MARL-7712',
        client_id: 'cli-metro',
        status: 'delivered',
        incoterms: 'DDP',
        order_date: '2026-12-14',
        requested_delivery_date: '2026-12-21',
        delivery_dc: 'METRO Logistics Marl',
        temp_regime: 'ambient',
        rebate_pct: 3.5,
        freight_eur: 980,
        docs_sanitary: 1,
        notes: 'HoReCa Christmas peak stock delivered on time.',
        items: [
          { product_id: 'prod-evoo-5l', lot_id: 'lot-01', cases_qty: 96, units_per_case: 4, cases_per_pallet: 48, unit_price_eur: 44.90, unit_cost_eur: 34.95 },
          { product_id: 'prod-jamon-leg', lot_id: 'lot-03', cases_qty: 40, units_per_case: 1, cases_per_pallet: 40, unit_price_eur: 229.00, unit_cost_eur: 174.50 }
        ]
      });

      seedOrder({
        id: 'ord-1005',
        order_number: 'RG-2026-1045',
        edi_po_reference: 'FP-MUC-2209',
        client_id: 'cli-frische',
        status: 'invoiced',
        incoterms: 'DDP',
        order_date: '2026-12-10',
        requested_delivery_date: '2026-12-16',
        delivery_dc: 'FrischeParadies Frischehub München',
        temp_regime: 'chilled',
        rebate_pct: 2.0,
        freight_eur: 640,
        docs_sanitary: 1,
        notes: 'Paid within 14-day Skonto window.',
        items: [
          { product_id: 'prod-manchego-12m', lot_id: 'lot-06', cases_qty: 45, units_per_case: 14, cases_per_pallet: 90, unit_price_eur: 4.90, unit_cost_eur: 3.55 },
          { product_id: 'prod-octopus', lot_id: 'lot-08', cases_qty: 60, units_per_case: 24, cases_per_pallet: 100, unit_price_eur: 5.95, unit_cost_eur: 4.22 }
        ]
      });

      seedOrder({
        id: 'ord-1006',
        order_number: 'RG-2026-1046',
        edi_po_reference: 'EDK-SB-61045',
        client_id: 'cli-edeka-sb',
        status: 'in_transit',
        incoterms: 'DDP',
        order_date: '2026-12-24',
        requested_delivery_date: '2026-12-31',
        delivery_dc: 'EDEKA Logistikzentrum Gaimersheim',
        temp_regime: 'chilled',
        rebate_pct: 4.0,
        freight_eur: 1180,
        docs_sanitary: 0,
        notes: 'Fresh winter citrus campaign.',
        items: [
          { product_id: 'prod-oranges', lot_id: 'lot-10', cases_qty: 162, units_per_case: 6, cases_per_pallet: 54, unit_price_eur: 2.95, unit_cost_eur: 2.20 },
          { product_id: 'prod-gazpacho', lot_id: 'lot-09', cases_qty: 80, units_per_case: 6, cases_per_pallet: 80, unit_price_eur: 2.35, unit_cost_eur: 1.69 }
        ]
      });

      seedOrder({
        id: 'ord-1007',
        order_number: 'RG-2026-1047',
        edi_po_reference: 'ALDI-PROMO-Q1',
        client_id: 'cli-aldi-sued',
        status: 'draft',
        incoterms: 'DDP',
        order_date: '2026-12-29',
        requested_delivery_date: '2027-01-18',
        delivery_dc: 'ALDI Zentrallager Dormagen',
        temp_regime: 'ambient',
        rebate_pct: 2.5,
        freight_eur: 3200,
        docs_sanitary: 0,
        notes: 'Draft allocation for Spanische Woche promotional listing.',
        items: [
          { product_id: 'prod-evoo-bio', lot_id: 'lot-02', cases_qty: 300, units_per_case: 12, cases_per_pallet: 75, unit_price_eur: 6.75, unit_cost_eur: 5.38 },
          { product_id: 'prod-rioja-reserva', lot_id: 'lot-07', cases_qty: 190, units_per_case: 6, cases_per_pallet: 95, unit_price_eur: 8.65, unit_cost_eur: 6.55 }
        ]
      });

      // 6. Shipments (Spain -> Germany Cold-Chain & Road Freight)
      const insertShip = this.db.prepare(`
        INSERT INTO shipments (
          id, shipment_number, order_id, carrier, cmr_number, truck_plate,
          origin_hub, destination_dc, departure_date, eta_date,
          temp_setpoint_c, temp_recorded_c, temp_alert, pallets_count, freight_cost_eur, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const shipments = [
        ['shp-01', 'SHP-ESDE-401', 'ord-1001', 'Nagel-Group Food Logistics', 'CMR-2026-99412', 'ES-4821-KLM', 'Guijuelo / Salamanca', 'EDEKA Lager Moers', '2026-12-28', '2026-12-31', 4.0, 3.9, 0, 2.3, 1450, 'in_transit', 'Passed Lyon cold-chain checkpoint; on time for 06:30 Fixtermin.'],
        ['shp-02', 'SHP-ESDE-402', 'ord-1006', 'Primafrio Reefer Express', 'CMR-2026-99455', 'ES-9104-MNP', 'Valencia Mercavalencia', 'EDEKA Gaimersheim', '2026-12-29', '2026-12-31', 5.0, 5.1, 0, 4.0, 1180, 'in_transit', 'Dual-driver express reefer crossing Brenner/Switzerland corridor.'],
        ['shp-03', 'SHP-ESDE-403', 'ord-1003', 'Dachser Food Logistics', 'CMR-2026-99480', 'DE-HN-8821', 'Düsseldorf Ambient DC', 'Kaufland Möckmühl', '2027-01-02', '2027-01-03', 18.0, 17.8, 0, 4.0, 1620, 'scheduled', 'Cross-dock consolidation from Galicia & Jaén stock.'],
        ['shp-04', 'SHP-ESDE-404', 'ord-1002', 'Dachser Food Logistics', 'CMR-2026-99491', 'ES-3320-JKL', 'Jaén / Haro (Groupage)', 'REWE Dortmund-Asseln', '2026-12-31', '2027-01-04', 15.0, 15.2, 0, 5.0, 1850, 'loading_es', 'Loading EVOO in Jaén, topping off with Rioja pallets in Haro.'],
        ['shp-05', 'SHP-ESDE-405', 'ord-1004', 'Acotral / Nagel Partner', 'CMR-2026-98904', 'DE-DU-4410', 'Düsseldorf Ambient DC', 'METRO Logistics Marl', '2026-12-20', '2026-12-21', 16.0, 16.1, 0, 3.0, 980, 'delivered', 'POD signed without discrepancies.'],
        ['shp-06', 'SHP-ESDE-406', null, 'Primafrio Reefer Express', 'CMR-2026-99108', 'ES-7741-LQR', 'Valencia / Murcia', 'Hamburg Cold Hub', '2026-12-26', '2026-12-28', 4.0, 7.4, 1, 8.0, 2150, 'delayed', 'Reefer compressor alarm near Basel (+7.4°C for 45 min). Lot LOT-LEVA-261215 placed in QA quarantine.']
      ];
      for (const s of shipments) insertShip.run(...s);

      // 7. Quality Claims & Supermarket Chargebacks
      const insertClaim = this.db.prepare(`
        INSERT INTO claims (
          id, claim_number, client_id, order_id, lot_id, category, severity,
          financial_impact_eur, status, description, root_cause, corrective_action, reported_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const claims = [
        ['clm-01', 'CLM-2026-081', 'cli-edeka-sb', 'ord-1006', 'lot-09', 'temperature_excursion', 'high', 2450, 'investigating', 'Inbound reefer logger recorded +7.4°C for 45 minutes during Valencia–Hamburg transit.', 'Reefer compressor fault on carrier Primafrio trailer.', 'Lot quarantined in Hamburg Cold Hub; micro-lab test ordered; carrier insurance notified.', '2026-12-28'],
        ['clm-02', 'CLM-2026-082', 'cli-rewe-west', 'ord-1002', 'lot-04', 'shelf_life_rejection', 'medium', 1180, 'open', 'REWE Dortmund receiving flagged 18 cases of Jamón Ibérico with 71% remaining MHD (below 80% contract threshold).', 'Older lot LOT-GUIJ-261001 accidentally picked ahead of newer batch.', 'Re-allocated remaining LOT-GUIJ-261001 to METRO Cash & Carry; updated FEFO picking rule.', '2026-12-26'],
        ['clm-03', 'CLM-2026-079', 'cli-kaufland', 'ord-1003', 'lot-08', 'labeling_error', 'low', 420, 'provider_debit', 'Missing German allergen bolding on 2 outer cases of Galician Mussels.', 'Label roll mismatch at Galicia cannery.', 'Debit note issued to Conservas Rías Baixas S.L.; re-labeled at Düsseldorf DC.', '2026-12-19'],
        ['clm-04', 'CLM-2026-075', 'cli-edeka-rr', 'ord-1001', 'lot-01', 'late_delivery', 'medium', 650, 'resolved', 'Fixtermin missed by 55 minutes at EDEKA Moers due to A3 highway closure.', 'Traffic congestion outside Frankfurt.', 'Force majeure proof accepted by EDEKA; chargeback waived by 50% (€325 credit).', '2026-12-11']
      ];
      for (const cl of claims) insertClaim.run(...cl);

      this.db.exec('COMMIT;');
    } catch (err) {
      this.db.exec('ROLLBACK;');
      throw err;
    }
  }
}
