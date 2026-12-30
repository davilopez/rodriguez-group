import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('lots')
export class LotsController {
  constructor(private readonly dbService: DatabaseService) {}

  private enrichLot(l: any) {
    const now = Date.now();
    const prodMs = new Date(l.production_date).getTime();
    const bbdMs = new Date(l.bbd_date).getTime();
    const totalSpan = Math.max(1, bbdMs - prodMs);
    const remainingMs = bbdMs - now;
    const remainingPct = Math.max(0, Math.min(100, Math.round((remainingMs / totalSpan) * 100)));
    const daysLeft = Math.ceil(remainingMs / (1000 * 60 * 60 * 24));
    return {
      ...l,
      remaining_shelf_life_pct: remainingPct,
      days_until_bbd: daysLeft,
      edeka_compliant: remainingPct >= 75 && l.status === 'available' && l.temp_status === 'ok',
    };
  }

  @Get()
  findAll(@Query('status') status?: string, @Query('q') q?: string) {
    const db = this.dbService.db;
    let sql = `
      SELECT l.*, p.name as product_name, p.sku, p.gtin, p.storage_regime, p.cases_per_pallet,
             pr.name as provider_name, pr.region as provider_region
      FROM lots l
      JOIN products p ON p.id = l.product_id
      JOIN providers pr ON pr.id = l.provider_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (status && status !== 'all') {
      sql += ' AND l.status = ?';
      params.push(status);
    }
    if (q) {
      sql += ' AND (LOWER(l.lot_number) LIKE ? OR LOWER(p.name) LIKE ? OR LOWER(pr.name) LIKE ? OR LOWER(l.warehouse_location) LIKE ?)';
      const like = `%${q.toLowerCase()}%`;
      params.push(like, like, like, like);
    }
    sql += ' ORDER BY l.bbd_date ASC';
    return db.prepare(sql).all(...params).map((l: any) => this.enrichLot(l));
  }

  @Get(':id/trace')
  traceRecall(@Param('id') id: string) {
    const db = this.dbService.db;
    const lot = db
      .prepare(`
        SELECT l.*, p.name as product_name, p.sku, p.gtin, pr.name as provider_name, pr.region as provider_region, pr.contact_email as provider_email, pr.contact_phone as provider_phone
        FROM lots l
        JOIN products p ON p.id = l.product_id
        JOIN providers pr ON pr.id = l.provider_id
        WHERE l.id = ?
      `)
      .get(id);
    if (!lot) throw new NotFoundException('Lot not found');

    const affectedOrders = db
      .prepare(`
        SELECT o.id, o.order_number, o.edi_po_reference, o.order_date, o.requested_delivery_date, o.status,
               c.id as client_id, c.name as client_name, c.parent_group, c.contact_name, c.contact_email, c.contact_phone,
               oi.cases_qty, oi.line_total_eur
        FROM order_items oi
        JOIN orders o ON o.id = oi.order_id
        JOIN clients c ON c.id = o.client_id
        WHERE oi.lot_id = ?
        ORDER BY o.order_date DESC
      `)
      .all(id);

    const claims = db
      .prepare('SELECT * FROM claims WHERE lot_id = ? ORDER BY reported_date DESC')
      .all(id);

    return {
      lot: this.enrichLot(lot),
      affected_orders: affectedOrders,
      affected_clients_count: new Set(affectedOrders.map((o: any) => o.client_id)).size,
      total_shipped_cases: affectedOrders.reduce((s: number, o: any) => s + Number(o.cases_qty || 0), 0),
      claims,
    };
  }

  @Post()
  create(@Body() body: any) {
    const db = this.dbService.db;
    const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(body.product_id);
    if (!prod) throw new NotFoundException('Product not found');
    const id = this.dbService.uuid('lot');
    db.prepare(`
      INSERT INTO lots (
        id, lot_number, product_id, provider_id, production_date, bbd_date,
        initial_cases, available_cases, warehouse_location, temp_status, recorded_temp_c, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      body.lot_number || `LOT-ES-${Date.now().toString().slice(-6)}`,
      prod.id,
      body.provider_id || prod.provider_id,
      body.production_date || new Date().toISOString().slice(0, 10),
      body.bbd_date,
      Number(body.initial_cases ?? 100),
      Number(body.available_cases ?? body.initial_cases ?? 100),
      body.warehouse_location || 'Düsseldorf Ambient DC',
      body.temp_status || 'ok',
      body.recorded_temp_c !== undefined ? Number(body.recorded_temp_c) : 18.0,
      body.status || 'available',
      body.notes || null,
    );
    return this.enrichLot(db.prepare('SELECT * FROM lots WHERE id = ?').get(id));
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: any) {
    const db = this.dbService.db;
    const existing = db.prepare('SELECT id FROM lots WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Lot not found');
    const fields = ['available_cases', 'warehouse_location', 'temp_status', 'recorded_temp_c', 'status', 'notes'];
    const updates: string[] = [];
    const values: any[] = [];
    for (const f of fields) {
      if (body[f] !== undefined) {
        updates.push(`${f} = ?`);
        values.push(body[f]);
      }
    }
    if (updates.length > 0) {
      db.prepare(`UPDATE lots SET ${updates.join(', ')} WHERE id = ?`).run(...values, id);
    }
    return this.enrichLot(db.prepare('SELECT * FROM lots WHERE id = ?').get(id));
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    this.dbService.db.prepare('DELETE FROM lots WHERE id = ?').run(id);
    return { deleted: true, id };
  }
}
