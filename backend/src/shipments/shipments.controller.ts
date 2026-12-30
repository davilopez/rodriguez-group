import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('shipments')
export class ShipmentsController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(@Query('status') status?: string) {
    const db = this.dbService.db;
    let sql = `
      SELECT s.*, o.order_number, c.name as client_name
      FROM shipments s
      LEFT JOIN orders o ON o.id = s.order_id
      LEFT JOIN clients c ON c.id = o.client_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (status && status !== 'all') {
      sql += ' AND s.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY s.eta_date ASC';
    return db.prepare(sql).all(...params);
  }

  @Post()
  create(@Body() body: any) {
    const db = this.dbService.db;
    const id = this.dbService.uuid('shp');
    const seq = db.prepare('SELECT COUNT(*) as c FROM shipments').get().c + 401;
    const setpoint = body.temp_setpoint_c !== undefined ? Number(body.temp_setpoint_c) : 4.0;
    const recorded = body.temp_recorded_c !== undefined ? Number(body.temp_recorded_c) : setpoint;
    const tempAlert = Math.abs(recorded - setpoint) > 2.5 ? 1 : 0;

    db.prepare(`
      INSERT INTO shipments (
        id, shipment_number, order_id, carrier, cmr_number, truck_plate,
        origin_hub, destination_dc, departure_date, eta_date,
        temp_setpoint_c, temp_recorded_c, temp_alert, pallets_count, freight_cost_eur, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      body.shipment_number || `SHP-ESDE-${seq}`,
      body.order_id || null,
      body.carrier || 'Dachser Food Logistics',
      body.cmr_number || `CMR-2026-${Math.floor(90000 + Math.random() * 9999)}`,
      body.truck_plate || 'ES-5512-LMN',
      body.origin_hub || 'Valencia / Jaén',
      body.destination_dc || 'Düsseldorf Ambient DC',
      body.departure_date || new Date().toISOString().slice(0, 10),
      body.eta_date || new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
      setpoint,
      recorded,
      tempAlert,
      Number(body.pallets_count ?? 6),
      Number(body.freight_cost_eur ?? 1450),
      body.status || 'scheduled',
      body.notes || null,
    );
    return db.prepare('SELECT * FROM shipments WHERE id = ?').get(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: any) {
    const db = this.dbService.db;
    const existing = db.prepare('SELECT * FROM shipments WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Shipment not found');
    const fields = ['status', 'temp_recorded_c', 'temp_alert', 'eta_date', 'truck_plate', 'notes'];
    const updates: string[] = [];
    const values: any[] = [];
    for (const f of fields) {
      if (body[f] !== undefined) {
        updates.push(`${f} = ?`);
        values.push(body[f]);
      }
    }
    if (updates.length > 0) {
      db.prepare(`UPDATE shipments SET ${updates.join(', ')} WHERE id = ?`).run(...values, id);
    }
    return db.prepare('SELECT * FROM shipments WHERE id = ?').get(id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    this.dbService.db.prepare('DELETE FROM shipments WHERE id = ?').run(id);
    return { deleted: true, id };
  }
}
