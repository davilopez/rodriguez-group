import { Body, Controller, Delete, Get, Headers, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('labels')
export class LabelsController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(@Query('country') country?: string) {
    const db = this.dbService.db;
    let sql = `
      SELECT l.*,
             pr.name as provider_name,
             c.name as client_name,
             c.parent_group,
             p.name as product_name,
             p.sku as product_sku,
             (SELECT COUNT(*) FROM label_orders lo WHERE lo.label_id = l.id AND lo.status != 'delivered') as open_print_orders
      FROM labels l
      JOIN providers pr ON pr.id = l.provider_id
      JOIN clients c ON c.id = l.client_id
      JOIN products p ON p.id = l.product_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (country && country !== 'all') {
      sql += ' AND l.country_code = ?';
      params.push(country);
    }
    sql += ' ORDER BY CASE WHEN l.stock_qty <= l.min_stock_qty THEN 0 ELSE 1 END, l.country_code ASC, l.label_code ASC';
    return db.prepare(sql).all(...params).map((l: any) => ({
      ...l,
      is_low_stock: Number(l.stock_qty) <= Number(l.min_stock_qty),
    }));
  }

  @Post()
  create(@Headers('authorization') auth: string | undefined, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const id = this.dbService.uuid('lbl');
    this.dbService.db
      .prepare(`
        INSERT INTO labels (
          id, provider_id, client_id, product_id, country_code, label_code, version,
          artwork_filename, approval_status, stock_qty, min_stock_qty, lead_time_days, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        body.provider_id,
        body.client_id,
        body.product_id,
        (body.country_code || 'DE').toUpperCase(),
        body.label_code || `LBL-${Date.now().toString().slice(-5)}`,
        body.version || 'v1.0',
        body.artwork_filename || null,
        body.approval_status || 'draft',
        Number(body.stock_qty || 0),
        Number(body.min_stock_qty || 5000),
        Number(body.lead_time_days || 14),
        body.notes || null,
      );
    this.dbService.logAudit(actor, 'label', id, 'create', `Etikett angelegt: ${body.label_code} (${body.country_code})`);
    return this.dbService.db.prepare('SELECT * FROM labels WHERE id = ?').get(id);
  }

  @Post(':id/deduct')
  deductStock(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: { qty?: number; reason?: string },
  ) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const existing = db.prepare('SELECT * FROM labels WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Label not found');
    const qty = Math.max(1, Number(body.qty || 0));
    const nextQty = Math.max(0, Number(existing.stock_qty) - qty);
    db.prepare("UPDATE labels SET stock_qty = ?, last_updated_at = datetime('now') WHERE id = ?").run(nextQty, id);
    this.dbService.logAudit(
      actor,
      'label',
      id,
      'update',
      `Etikettenbestand ${existing.label_code} reduziert (-${qty} Stk → ${nextQty})`,
      { reason: body.reason || 'Auslieferung' },
    );
    return { ...existing, stock_qty: nextQty, is_low_stock: nextQty <= existing.min_stock_qty };
  }

  @Post(':id/orders')
  createPrintOrder(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: { order_qty?: number; printer_supplier?: string; expected_date?: string },
  ) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const existing = db.prepare('SELECT * FROM labels WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Label not found');
    const loId = this.dbService.uuid('lbo');
    const qty = Math.max(500, Number(body.order_qty || 10000));
    const expDate =
      body.expected_date ||
      new Date(Date.now() + Number(existing.lead_time_days || 14) * 86400000).toISOString().slice(0, 10);

    db.prepare(`
      INSERT INTO label_orders (id, label_id, order_qty, printer_supplier, expected_date, status)
      VALUES (?, ?, ?, ?, ?, 'ordered')
    `).run(loId, id, qty, body.printer_supplier || 'Etikettendruckerei Nord GmbH', expDate);

    this.dbService.logAudit(
      actor,
      'label_order',
      loId,
      'create',
      `Druckauftrag für ${existing.label_code} (${existing.country_code}): ${qty} Stk, ETA ${expDate}`,
    );
    return db.prepare('SELECT * FROM label_orders WHERE id = ?').get(loId);
  }

  @Patch(':id')
  update(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const existing = this.dbService.db.prepare('SELECT id, label_code FROM labels WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Label not found');
    const fields = ['version', 'artwork_filename', 'approval_status', 'stock_qty', 'min_stock_qty', 'lead_time_days', 'notes'];
    const updates: string[] = [];
    const values: any[] = [];
    for (const f of fields) {
      if (body[f] !== undefined) {
        updates.push(`${f} = ?`);
        values.push(body[f]);
      }
    }
    if (updates.length > 0) {
      updates.push("last_updated_at = datetime('now')");
      this.dbService.db.prepare(`UPDATE labels SET ${updates.join(', ')} WHERE id = ?`).run(...values, id);
      this.dbService.logAudit(actor, 'label', id, 'update', `Etikett aktualisiert: ${existing.label_code}`, body);
    }
    return this.dbService.db.prepare('SELECT * FROM labels WHERE id = ?').get(id);
  }

  @Delete(':id')
  remove(@Headers('authorization') auth: string | undefined, @Param('id') id: string) {
    const actor = this.dbService.requirePermission(auth, 'can_delete_master_data');
    this.dbService.db.prepare('DELETE FROM labels WHERE id = ?').run(id);
    this.dbService.logAudit(actor, 'label', id, 'delete', `Etikett gelöscht: ${id}`);
    return { deleted: true, id };
  }
}
