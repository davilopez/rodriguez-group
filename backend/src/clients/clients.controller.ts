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
    return { ...client, activities, orders };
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
