import { Body, Controller, Delete, Get, Headers, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('agreements')
export class AgreementsController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(@Query('business_model') model?: string) {
    const db = this.dbService.db;
    let sql = `
      SELECT a.*,
             pr.name as provider_name,
             c.name as client_name,
             c.parent_group,
             p.name as product_name,
             p.sku as product_sku,
             u.full_name as rep_name
      FROM commercial_agreements a
      JOIN providers pr ON pr.id = a.provider_id
      JOIN clients c ON c.id = a.client_id
      LEFT JOIN products p ON p.id = a.product_id
      LEFT JOIN users u ON u.id = a.rep_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (model && model !== 'all') {
      sql += ' AND a.business_model = ?';
      params.push(model);
    }
    sql += ' ORDER BY a.created_at DESC';
    return db.prepare(sql).all(...params);
  }

  /**
   * Auto-detects business_model ('direct_sale' | 'commission') from stored
   * (Producer x Client x Product) commercial agreements.
   */
  @Get('detect')
  detect(
    @Query('client_id') clientId?: string,
    @Query('product_id') productId?: string,
    @Query('provider_id') providerId?: string,
  ) {
    const db = this.dbService.db;
    if (!clientId) return { business_model: 'direct_sale', matched: false };

    let resolvedProviderId = providerId;
    if (!resolvedProviderId && productId) {
      const prod = db.prepare('SELECT provider_id FROM products WHERE id = ?').get(productId);
      resolvedProviderId = prod?.provider_id;
    }

    // 1. Exact match: provider + client + product
    if (resolvedProviderId && productId) {
      const exact = db
        .prepare(`
          SELECT * FROM commercial_agreements
          WHERE provider_id = ? AND client_id = ? AND product_id = ? AND is_active = 1
          LIMIT 1
        `)
        .get(resolvedProviderId, clientId, productId);
      if (exact) return { ...exact, matched: true, match_level: 'product' };
    }

    // 2. Fallback match: provider + client (any product)
    if (resolvedProviderId) {
      const pair = db
        .prepare(`
          SELECT * FROM commercial_agreements
          WHERE provider_id = ? AND client_id = ? AND product_id IS NULL AND is_active = 1
          LIMIT 1
        `)
        .get(resolvedProviderId, clientId);
      if (pair) return { ...pair, matched: true, match_level: 'provider_client' };
    }

    return { business_model: 'direct_sale', commission_rate: 0, rep_commission_pct: 0, matched: false };
  }

  @Post()
  create(@Headers('authorization') auth: string | undefined, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const id = this.dbService.uuid('agr');
    this.dbService.db
      .prepare(`
        INSERT INTO commercial_agreements (
          id, provider_id, client_id, product_id, business_model, commission_type,
          commission_rate, purchase_price_eur, sale_price_eur, rep_id, rep_commission_pct,
          valid_from, valid_to, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        body.provider_id,
        body.client_id,
        body.product_id || null,
        body.business_model === 'commission' ? 'commission' : 'direct_sale',
        body.commission_type || 'pct_revenue',
        Number(body.commission_rate ?? 0),
        body.purchase_price_eur !== undefined ? Number(body.purchase_price_eur) : null,
        body.sale_price_eur !== undefined ? Number(body.sale_price_eur) : null,
        body.rep_id || null,
        Number(body.rep_commission_pct ?? 0),
        body.valid_from || new Date().toISOString().slice(0, 10),
        body.valid_to || null,
        body.notes || null,
      );

    this.dbService.logAudit(
      actor,
      'agreement',
      id,
      'create',
      `Vereinbarung angelegt (${body.business_model})`,
      body,
    );

    return this.dbService.db.prepare('SELECT * FROM commercial_agreements WHERE id = ?').get(id);
  }

  @Patch(':id')
  update(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const existing = this.dbService.db.prepare('SELECT id FROM commercial_agreements WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Agreement not found');

    const fields = [
      'business_model', 'commission_type', 'commission_rate', 'purchase_price_eur',
      'sale_price_eur', 'rep_id', 'rep_commission_pct', 'valid_from', 'valid_to', 'is_active', 'notes',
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
      this.dbService.db.prepare(`UPDATE commercial_agreements SET ${updates.join(', ')} WHERE id = ?`).run(...values, id);
      this.dbService.logAudit(actor, 'agreement', id, 'update', `Vereinbarung aktualisiert`, body);
    }
    return this.dbService.db.prepare('SELECT * FROM commercial_agreements WHERE id = ?').get(id);
  }

  @Delete(':id')
  remove(@Headers('authorization') auth: string | undefined, @Param('id') id: string) {
    const actor = this.dbService.requirePermission(auth, 'can_delete_master_data');
    this.dbService.db.prepare('DELETE FROM commercial_agreements WHERE id = ?').run(id);
    this.dbService.logAudit(actor, 'agreement', id, 'delete', `Vereinbarung gelöscht`);
    return { deleted: true, id };
  }
}
