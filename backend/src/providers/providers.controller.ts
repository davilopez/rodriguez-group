import { BadRequestException, Body, Controller, Delete, Get, Headers, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('providers')
export class ProvidersController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(@Query('q') q?: string) {
    const db = this.dbService.db;
    let sql = `
      SELECT pr.*,
        (SELECT COUNT(*) FROM products p WHERE p.provider_id = pr.id AND p.is_active = 1) as products_count,
        (SELECT COALESCE(SUM(l.available_cases), 0) FROM lots l WHERE l.provider_id = pr.id AND l.status = 'available') as stock_cases
      FROM providers pr
      WHERE 1=1
    `;
    const params: any[] = [];
    if (q) {
      sql += ' AND (LOWER(pr.name) LIKE ? OR LOWER(pr.region) LIKE ? OR LOWER(pr.specialty) LIKE ?)';
      const like = `%${q.toLowerCase()}%`;
      params.push(like, like, like);
    }
    sql += ' ORDER BY pr.quality_rating DESC, pr.name ASC';
    return db.prepare(sql).all(...params);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    const db = this.dbService.db;
    const provider = db.prepare('SELECT * FROM providers WHERE id = ?').get(id);
    if (!provider) throw new NotFoundException('Provider not found');
    const products = db
      .prepare('SELECT * FROM products WHERE provider_id = ? ORDER BY name ASC')
      .all(id);
    return { ...provider, products };
  }

  @Post()
  create(@Headers('authorization') auth: string | undefined, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const id = this.dbService.uuid('prov');
    db.prepare(`
      INSERT INTO providers (
        id, name, region, country, tax_id, specialty, certifications, cert_expiry_date,
        incoterms, lead_time_days, moq_pallets, temp_capability, payment_terms,
        sales_territory, production_sites, commission_default_pct,
        contact_name, contact_email, contact_phone, quality_rating, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      body.name,
      body.region || 'Andalucía',
      body.country || 'Spain',
      body.tax_id || null,
      body.specialty || 'Spanish Food Specialties',
      body.certifications || 'IFS Food v8',
      body.cert_expiry_date || '2027-12-31',
      body.incoterms || 'FCA',
      Number(body.lead_time_days ?? 6),
      Number(body.moq_pallets ?? 4),
      body.temp_capability || 'ambient',
      body.payment_terms || '30 days net',
      body.sales_territory || 'DACH',
      body.production_sites || null,
      Number(body.commission_default_pct ?? 5.0),
      body.contact_name || null,
      body.contact_email || null,
      body.contact_phone || null,
      Number(body.quality_rating ?? 4.7),
      body.status || 'active',
      body.notes || null,
    );
    this.dbService.logAudit(actor, 'provider', id, 'create', `Produzent angelegt: ${body.name}`);
    return this.findOne(id);
  }

  @Patch(':id')
  update(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const existing = db.prepare('SELECT id, name FROM providers WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Provider not found');
    const fields = [
      'name', 'region', 'country', 'tax_id', 'specialty', 'certifications', 'cert_expiry_date',
      'incoterms', 'lead_time_days', 'moq_pallets', 'temp_capability', 'payment_terms',
      'contact_name', 'contact_email', 'contact_phone', 'quality_rating', 'status',
      'sales_territory', 'production_sites', 'commission_default_pct', 'notes',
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
      db.prepare(`UPDATE providers SET ${updates.join(', ')} WHERE id = ?`).run(...values, id);
      this.dbService.logAudit(actor, 'provider', id, 'update', `Produzent aktualisiert: ${existing.name}`, body);
    }
    return this.findOne(id);
  }

  @Delete(':id')
  remove(@Headers('authorization') auth: string | undefined, @Param('id') id: string) {
    const actor = this.dbService.requirePermission(auth, 'can_delete_master_data');
    try {
      this.dbService.db.prepare('DELETE FROM providers WHERE id = ?').run(id);
    } catch {
      throw new BadRequestException(
        'Cannot delete provider with linked products or lots. Remove linked products first.',
      );
    }
    this.dbService.logAudit(actor, 'provider', id, 'delete', `Produzent gelöscht: ${id}`);
    return { deleted: true, id };
  }
}
