import { Body, Controller, Delete, Get, Headers, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('opportunities')
export class OpportunitiesController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(@Query('status') status?: string, @Query('rep_id') repId?: string) {
    const db = this.dbService.db;
    let sql = `
      SELECT o.*,
             pr.name as provider_name,
             p.name as product_name,
             p.sku as product_sku,
             p.exw_cost_eur,
             p.freight_cost_eur,
             c.name as client_name,
             c.parent_group,
             u.full_name as rep_name
      FROM sales_opportunities o
      JOIN providers pr ON pr.id = o.provider_id
      LEFT JOIN products p ON p.id = o.product_id
      JOIN clients c ON c.id = o.client_id
      LEFT JOIN users u ON u.id = o.rep_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (status && status !== 'all') {
      sql += ' AND o.status = ?';
      params.push(status);
    }
    if (repId && repId !== 'all') {
      sql += ' AND o.rep_id = ?';
      params.push(repId);
    }
    sql += ' ORDER BY CASE WHEN o.next_followup_date IS NULL THEN 1 ELSE 0 END, o.next_followup_date ASC';

    const today = new Date().toISOString().slice(0, 10);
    return db.prepare(sql).all(...params).map((o: any) => {
      const landed = Number(o.exw_cost_eur || 0) + Number(o.freight_cost_eur || 0);
      const marginPct =
        o.quoted_price_eur && o.quoted_price_eur > 0 && landed > 0
          ? +(((o.quoted_price_eur - landed) / o.quoted_price_eur) * 100).toFixed(1)
          : null;
      const isOverdue =
        Boolean(o.next_followup_date) &&
        o.next_followup_date < today &&
        !['listed', 'no_interest'].includes(o.status);
      return { ...o, projected_margin_pct: marginPct, is_overdue: isOverdue };
    });
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    const db = this.dbService.db;
    const opp = db
      .prepare(`
        SELECT o.*, pr.name as provider_name, p.name as product_name, c.name as client_name, u.full_name as rep_name
        FROM sales_opportunities o
        JOIN providers pr ON pr.id = o.provider_id
        LEFT JOIN products p ON p.id = o.product_id
        JOIN clients c ON c.id = o.client_id
        LEFT JOIN users u ON u.id = o.rep_id
        WHERE o.id = ?
      `)
      .get(id);
    if (!opp) throw new NotFoundException('Opportunity not found');
    const notes = db
      .prepare('SELECT * FROM opportunity_notes WHERE opportunity_id = ? ORDER BY created_at DESC')
      .all(id);
    return { ...opp, activity_notes: notes };
  }

  @Post()
  create(@Headers('authorization') auth: string | undefined, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const id = this.dbService.uuid('opp');
    this.dbService.db
      .prepare(`
        INSERT INTO sales_opportunities (
          id, provider_id, product_id, client_id, buyer_name, rep_id, status,
          sample_status, sample_sent_date, quoted_price_eur, quote_valid_until,
          expected_annual_eur, next_followup_date, next_action, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        body.provider_id,
        body.product_id || null,
        body.client_id,
        body.buyer_name || null,
        body.rep_id || actor?.id || null,
        body.status || 'identified',
        body.sample_status || 'none',
        body.sample_sent_date || null,
        body.quoted_price_eur ? Number(body.quoted_price_eur) : null,
        body.quote_valid_until || null,
        Number(body.expected_annual_eur || 0),
        body.next_followup_date || null,
        body.next_action || null,
        body.notes || null,
      );

    this.dbService.logAudit(actor, 'opportunity', id, 'create', `Vertriebsprojekt angelegt (${body.status || 'identified'})`);
    return this.findOne(id);
  }

  @Patch(':id')
  update(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const existing = this.dbService.db.prepare('SELECT id FROM sales_opportunities WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Opportunity not found');
    const fields = [
      'buyer_name', 'rep_id', 'status', 'sample_status', 'sample_sent_date',
      'quoted_price_eur', 'quote_valid_until', 'expected_annual_eur',
      'next_followup_date', 'next_action', 'notes',
    ];
    const updates: string[] = [];
    const values: any[] = [];
    for (const f of fields) {
      if (body[f] !== undefined) {
        updates.push(`${f} = ?`);
        values.push(body[f]);
      }
    }
    if (updates.length > 0) {
      updates.push("updated_at = datetime('now')");
      this.dbService.db
        .prepare(`UPDATE sales_opportunities SET ${updates.join(', ')} WHERE id = ?`)
        .run(...values, id);
      this.dbService.logAudit(actor, 'opportunity', id, 'update', `Vertriebsstatus / Projekt aktualisiert`, body);
    }
    return this.findOne(id);
  }

  @Post(':id/notes')
  addNote(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: { activity_type?: string; summary?: string },
  ) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const noteId = this.dbService.uuid('opn');
    this.dbService.db
      .prepare(`
        INSERT INTO opportunity_notes (id, opportunity_id, activity_type, summary, author)
        VALUES (?, ?, ?, ?, ?)
      `)
      .run(noteId, id, body.activity_type || 'call', body.summary || '', actor?.full_name || 'Manuel Rodríguez');
    return this.findOne(id);
  }

  @Delete(':id')
  remove(@Headers('authorization') auth: string | undefined, @Param('id') id: string) {
    const actor = this.dbService.requirePermission(auth, 'can_delete_master_data');
    this.dbService.db.prepare('DELETE FROM sales_opportunities WHERE id = ?').run(id);
    this.dbService.logAudit(actor, 'opportunity', id, 'delete', `Vertriebsprojekt gelöscht: ${id}`);
    return { deleted: true, id };
  }
}
