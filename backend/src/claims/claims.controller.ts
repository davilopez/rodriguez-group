import { Body, Controller, Delete, Get, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('claims')
export class ClaimsController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(@Query('status') status?: string) {
    const db = this.dbService.db;
    let sql = `
      SELECT cl.*, c.name as client_name, c.parent_group, o.order_number, l.lot_number
      FROM claims cl
      JOIN clients c ON c.id = cl.client_id
      LEFT JOIN orders o ON o.id = cl.order_id
      LEFT JOIN lots l ON l.id = cl.lot_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (status && status !== 'all') {
      sql += ' AND cl.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY cl.reported_date DESC, cl.created_at DESC';
    return db.prepare(sql).all(...params);
  }

  @Post()
  create(@Body() body: any) {
    const db = this.dbService.db;
    const id = this.dbService.uuid('clm');
    const seq = db.prepare('SELECT COUNT(*) as c FROM claims').get().c + 83;
    db.prepare(`
      INSERT INTO claims (
        id, claim_number, client_id, order_id, lot_id, category, severity,
        financial_impact_eur, status, description, root_cause, corrective_action, reported_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      body.claim_number || `CLM-2026-0${seq}`,
      body.client_id,
      body.order_id || null,
      body.lot_id || null,
      body.category || 'damaged_packaging',
      body.severity || 'medium',
      Number(body.financial_impact_eur ?? 0),
      body.status || 'open',
      body.description,
      body.root_cause || null,
      body.corrective_action || null,
      body.reported_date || new Date().toISOString().slice(0, 10),
    );
    return db.prepare('SELECT * FROM claims WHERE id = ?').get(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: any) {
    const db = this.dbService.db;
    const existing = db.prepare('SELECT id FROM claims WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Claim not found');
    const fields = ['status', 'severity', 'financial_impact_eur', 'root_cause', 'corrective_action'];
    const updates: string[] = [];
    const values: any[] = [];
    for (const f of fields) {
      if (body[f] !== undefined) {
        updates.push(`${f} = ?`);
        values.push(body[f]);
      }
    }
    if (updates.length > 0) {
      db.prepare(`UPDATE claims SET ${updates.join(', ')} WHERE id = ?`).run(...values, id);
    }
    return db.prepare('SELECT * FROM claims WHERE id = ?').get(id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    this.dbService.db.prepare('DELETE FROM claims WHERE id = ?').run(id);
    return { deleted: true, id };
  }
}
