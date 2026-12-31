import { BadRequestException, Body, Controller, Delete, Get, Headers, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('clients')
export class ClientsController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(@Query('stage') stage?: string, @Query('q') q?: string) {
    const db = this.dbService.db;
    let sql = `
      SELECT c.*,
        (SELECT COUNT(*) FROM orders o WHERE o.client_id = c.id) as orders_count,
        (SELECT COUNT(*) FROM client_product_mappings m WHERE m.client_id = c.id AND m.listed_status = 'listed') as listed_products_count,
        (SELECT COALESCE(ROUND(SUM(o.total_eur), 2), 0) FROM orders o WHERE o.client_id = c.id AND o.status != 'cancelled') as ytd_revenue_eur
      FROM clients c
      WHERE 1=1
    `;
    const params: any[] = [];
    if (stage && stage !== 'all') {
      sql += ' AND c.lifecycle_stage = ?';
      params.push(stage);
    }
    if (q) {
      sql += ' AND (LOWER(c.name) LIKE ? OR LOWER(c.parent_group) LIKE ? OR LOWER(c.city) LIKE ? OR LOWER(c.contact_name) LIKE ?)';
      const like = `%${q.toLowerCase()}%`;
      params.push(like, like, like, like);
    }
    sql += ' ORDER BY ytd_revenue_eur DESC, c.name ASC';
    return db.prepare(sql).all(...params);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    const db = this.dbService.db;
    const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(id);
    if (!client) throw new NotFoundException('Client not found');
    const activities = db
      .prepare('SELECT * FROM client_activities WHERE client_id = ? ORDER BY created_at DESC')
      .all(id);
    const orders = db
      .prepare('SELECT * FROM orders WHERE client_id = ? ORDER BY order_date DESC')
      .all(id);
    const linked_products = this.getClientProducts(id);
    return { ...client, activities, orders, linked_products };
  }

  @Get(':id/products')
  getClientProducts(
    @Param('id') id: string,
    @Query('provider_id') providerId?: string,
    @Query('category') category?: string,
  ) {
    let sql = `
      SELECT m.*,
             p.name as product_name,
             p.spanish_name,
             p.sku as product_sku,
             p.gtin,
             p.category as category,
             p.wholesale_price_eur as catalog_price_eur,
             pr.id as provider_id,
             pr.name as provider_name,
             gc.id as category_id,
             gc.name_de as category_name_de,
             gc.name_es as category_name_es,
             pc.id as provider_category_id,
             pc.name_de as provider_category_de,
             pc.name_es as provider_category_es
      FROM client_product_mappings m
      JOIN products p ON p.id = m.product_id
      JOIN providers pr ON pr.id = p.provider_id
      LEFT JOIN product_categories gc ON gc.name_de = p.category OR gc.slug = p.category
      LEFT JOIN provider_categories pc ON pc.id = p.provider_category_id
      WHERE m.client_id = ?
    `;
    const params: any[] = [id];
    if (providerId && providerId !== 'all') {
      sql += ' AND pr.id = ?';
      params.push(providerId);
    }
    if (category && category !== 'all') {
      sql += ' AND (p.category = ? OR gc.id = ? OR gc.slug = ?)';
      params.push(category, category, category);
    }
    sql += `
      ORDER BY CASE m.listed_status WHEN 'listed' THEN 1 WHEN 'offered' THEN 2 ELSE 3 END, p.name ASC
    `;
    return this.dbService.db.prepare(sql).all(...params);
  }

  @Post(':id/products')
  linkProduct(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const client = db.prepare('SELECT id, name FROM clients WHERE id = ?').get(id);
    if (!client) throw new NotFoundException('Client not found');
    const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(body.product_id);
    if (!prod) throw new NotFoundException('Product not found');

    const existing = db
      .prepare('SELECT id FROM client_product_mappings WHERE client_id = ? AND product_id = ?')
      .get(id, prod.id);

    // Auto-fill from commercial_agreements if available
    const agr =
      db
        .prepare(
          'SELECT * FROM commercial_agreements WHERE provider_id = ? AND client_id = ? AND product_id = ? AND is_active = 1 LIMIT 1',
        )
        .get(prod.provider_id, id, prod.id) ||
      db
        .prepare(
          'SELECT * FROM commercial_agreements WHERE provider_id = ? AND client_id = ? AND product_id IS NULL AND is_active = 1 LIMIT 1',
        )
        .get(prod.provider_id, id);

    const model = body.business_model || agr?.business_model || 'direct_sale';
    const commRate = Number(body.commission_rate ?? agr?.commission_rate ?? (model === 'commission' ? 5.0 : 3.0));
    const price = Number(body.agreed_price_eur ?? agr?.sale_price_eur ?? prod.wholesale_price_eur);

    if (existing) {
      db.prepare(`
        UPDATE client_product_mappings
        SET customer_sku = ?, listed_status = ?, agreed_price_eur = ?,
            business_model = ?, commission_rate = ?, agreement_id = ?, notes = ?
        WHERE id = ?
      `).run(
        body.customer_sku || null,
        body.listed_status || 'listed',
        price,
        model,
        commRate,
        body.agreement_id || agr?.id || null,
        body.notes || null,
        existing.id,
      );
      this.dbService.logAudit(actor, 'client_product', existing.id, 'update', `Produktzuordnung aktualisiert: ${client.name} ↔ ${prod.name}`);
      return this.getClientProducts(id);
    }

    const mapId = this.dbService.uuid('cpm');
    db.prepare(`
      INSERT INTO client_product_mappings (
        id, client_id, product_id, agreement_id, customer_sku, listed_status,
        agreed_price_eur, business_model, commission_rate, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      mapId,
      id,
      prod.id,
      body.agreement_id || agr?.id || null,
      body.customer_sku || null,
      body.listed_status || 'listed',
      price,
      model,
      commRate,
      body.notes || null,
    );
    this.dbService.logAudit(actor, 'client_product', mapId, 'create', `Produkt freigegeben für ${client.name}: ${prod.name} (${model})`);
    return this.getClientProducts(id);
  }

  @Patch(':id/products/:mappingId')
  updateLinkedProduct(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Param('mappingId') mappingId: string,
    @Body() body: any,
  ) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const fields = ['customer_sku', 'listed_status', 'agreed_price_eur', 'business_model', 'commission_rate', 'notes'];
    const updates: string[] = [];
    const values: any[] = [];
    for (const f of fields) {
      if (body[f] !== undefined) {
        updates.push(`${f} = ?`);
        values.push(body[f]);
      }
    }
    if (updates.length > 0) {
      this.dbService.db
        .prepare(`UPDATE client_product_mappings SET ${updates.join(', ')} WHERE id = ? AND client_id = ?`)
        .run(...values, mappingId, id);
      this.dbService.logAudit(actor, 'client_product', mappingId, 'update', `Produktfreigabe geändert`, body);
    }
    return this.getClientProducts(id);
  }

  @Delete(':id/products/:mappingId')
  unlinkProduct(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Param('mappingId') mappingId: string,
  ) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    this.dbService.db
      .prepare('DELETE FROM client_product_mappings WHERE id = ? AND client_id = ?')
      .run(mappingId, id);
    this.dbService.logAudit(actor, 'client_product', mappingId, 'delete', `Produktzuordnung entfernt`);
    return this.getClientProducts(id);
  }

  @Post()
  create(@Headers('authorization') auth: string | undefined, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const id = this.dbService.uuid('cli');
    db.prepare(`
      INSERT INTO clients (
        id, name, parent_group, client_type, lifecycle_stage, gln_code, edi_enabled,
        city, country, delivery_dc, billing_address, customer_number, assigned_rep_id,
        contact_name, contact_role, contact_email, contact_phone,
        account_manager, payment_terms, rebate_pct, min_shelf_life_pct, credit_limit_eur,
        annual_potential_eur, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      body.name,
      body.parent_group || body.name,
      body.client_type || 'supermarket_chain',
      body.lifecycle_stage || 'lead',
      body.gln_code || null,
      body.edi_enabled ? 1 : 0,
      body.city || 'Düsseldorf',
      body.country || 'Germany',
      body.delivery_dc || null,
      body.billing_address || null,
      body.customer_number || null,
      body.assigned_rep_id || null,
      body.contact_name || null,
      body.contact_role || null,
      body.contact_email || null,
      body.contact_phone || null,
      body.account_manager || 'Manuel Rodríguez',
      body.payment_terms || '30 days net',
      Number(body.rebate_pct ?? 3.0),
      Number(body.min_shelf_life_pct ?? 75),
      Number(body.credit_limit_eur ?? 250000),
      Number(body.annual_potential_eur ?? 500000),
      body.notes || null,
    );
    this.dbService.logAudit(actor, 'client', id, 'create', `Kunde angelegt: ${body.name}`);
    return this.findOne(id);
  }

  @Patch(':id')
  update(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Client not found');

    const fields = [
      'name', 'parent_group', 'client_type', 'lifecycle_stage', 'gln_code', 'edi_enabled',
      'city', 'country', 'delivery_dc', 'contact_name', 'contact_role', 'contact_email',
      'contact_phone', 'account_manager', 'payment_terms', 'rebate_pct', 'min_shelf_life_pct',
      'credit_limit_eur', 'annual_potential_eur', 'customer_number', 'billing_address',
      'assigned_rep_id', 'notes',
    ];
    const updates: string[] = [];
    const values: any[] = [];
    for (const f of fields) {
      if (body[f] !== undefined) {
        updates.push(`${f} = ?`);
        values.push(f === 'edi_enabled' ? (body[f] ? 1 : 0) : body[f]);
      }
    }
    if (updates.length > 0) {
      updates.push("updated_at = datetime('now')");
      db.prepare(`UPDATE clients SET ${updates.join(', ')} WHERE id = ?`).run(...values, id);
      this.dbService.logAudit(actor, 'client', id, 'update', `Kunde aktualisiert: ${existing.name}`, body);
    }
    return this.findOne(id);
  }

  @Post(':id/activities')
  addActivity(@Param('id') id: string, @Body() body: any) {
    const db = this.dbService.db;
    const existing = db.prepare('SELECT id FROM clients WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Client not found');
    const actId = this.dbService.uuid('act');
    db.prepare(`
      INSERT INTO client_activities (id, client_id, activity_type, summary, author)
      VALUES (?, ?, ?, ?, ?)
    `).run(actId, id, body.activity_type || 'note', body.summary, body.author || 'Elena Rodríguez');
    return db.prepare('SELECT * FROM client_activities WHERE id = ?').get(actId);
  }

  @Delete(':id')
  remove(@Headers('authorization') auth: string | undefined, @Param('id') id: string) {
    const actor = this.dbService.requirePermission(auth, 'can_delete_master_data');
    const db = this.dbService.db;
    try {
      db.prepare('DELETE FROM clients WHERE id = ?').run(id);
    } catch {
      throw new BadRequestException(
        'Cannot delete client with existing orders or claims. Archive or remove linked records first.',
      );
    }
    this.dbService.logAudit(actor, 'client', id, 'delete', `Kunde gelöscht: ${id}`);
    return { deleted: true, id };
  }
}
