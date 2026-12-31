import { Body, Controller, Delete, Get, Headers, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('products')
export class ProductsController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(
    @Query('provider_id') providerId?: string,
    @Query('category') category?: string,
    @Query('regime') regime?: string,
    @Query('q') q?: string,
  ) {
    const db = this.dbService.db;
    let sql = `
      SELECT p.*, pr.name as provider_name, pr.region as provider_region,
        pc.name_de as provider_category_de, pc.name_es as provider_category_es,
        (SELECT COALESCE(SUM(l.available_cases), 0) FROM lots l WHERE l.product_id = p.id AND l.status = 'available') as available_cases,
        (SELECT GROUP_CONCAT(c.name, ', ') FROM client_product_mappings m JOIN clients c ON c.id = m.client_id WHERE m.product_id = p.id AND m.listed_status = 'listed') as listed_clients
      FROM products p
      JOIN providers pr ON pr.id = p.provider_id
      LEFT JOIN provider_categories pc ON pc.id = p.provider_category_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (providerId && providerId !== 'all') {
      sql += ' AND p.provider_id = ?';
      params.push(providerId);
    }
    if (category && category !== 'all') {
      sql += ' AND p.category = ?';
      params.push(category);
    }
    if (regime && regime !== 'all') {
      sql += ' AND p.storage_regime = ?';
      params.push(regime);
    }
    if (q) {
      sql += ' AND (LOWER(p.name) LIKE ? OR LOWER(p.spanish_name) LIKE ? OR LOWER(p.sku) LIKE ? OR p.gtin LIKE ? OR LOWER(pr.name) LIKE ?)';
      const like = `%${q.toLowerCase()}%`;
      params.push(like, like, like, like, like);
    }
    sql += ' ORDER BY p.category ASC, p.name ASC';
    const rows = db.prepare(sql).all(...params);
    return rows.map((p: any) => {
      const landed = +(Number(p.exw_cost_eur) + Number(p.freight_cost_eur)).toFixed(2);
      const marginEur = +(Number(p.wholesale_price_eur) - landed).toFixed(2);
      const marginPct = p.wholesale_price_eur > 0 ? +((marginEur / p.wholesale_price_eur) * 100).toFixed(1) : 0;
      return { ...p, landed_cost_eur: landed, margin_eur: marginEur, margin_pct: marginPct };
    });
  }

  @Post()
  create(@Headers('authorization') auth: string | undefined, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const id = this.dbService.uuid('prod');
    db.prepare(`
      INSERT INTO products (
        id, provider_id, sku, gtin, name, spanish_name, category, provider_category_id, origin_do,
        storage_regime, temp_range, shelf_life_days, units_per_case, cases_per_pallet,
        unit_weight_kg, exw_cost_eur, freight_cost_eur, wholesale_price_eur,
        allergens, certifications
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      body.provider_id,
      body.sku,
      body.gtin || `8412345${Math.floor(100000 + Math.random() * 899999)}`,
      body.name,
      body.spanish_name || body.name,
      body.category || 'Fleischprodukte',
      body.provider_category_id || null,
      body.origin_do || 'Spain',
      body.storage_regime || 'ambient',
      body.temp_range || '15-22°C',
      Number(body.shelf_life_days ?? 365),
      Number(body.units_per_case ?? 12),
      Number(body.cases_per_pallet ?? 60),
      Number(body.unit_weight_kg ?? 0.5),
      Number(body.exw_cost_eur),
      Number(body.freight_cost_eur ?? 0.25),
      Number(body.wholesale_price_eur),
      body.allergens || 'None',
      body.certifications || 'IFS Food',
    );
    this.dbService.logAudit(actor, 'product', id, 'create', `Artikel angelegt: ${body.name} (${body.sku})`);
    return db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  }

  @Patch(':id')
  update(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const existing = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Product not found');
    const fields = [
      'provider_id', 'sku', 'gtin', 'name', 'spanish_name', 'category', 'provider_category_id', 'origin_do',
      'storage_regime', 'temp_range', 'shelf_life_days', 'units_per_case', 'cases_per_pallet',
      'unit_weight_kg', 'exw_cost_eur', 'freight_cost_eur', 'wholesale_price_eur',
      'allergens', 'certifications', 'ingredients_de', 'ingredients_es', 'customer_sku', 'is_active',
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
      db.prepare(`UPDATE products SET ${updates.join(', ')} WHERE id = ?`).run(...values, id);
      if (body.exw_cost_eur !== undefined || body.wholesale_price_eur !== undefined) {
        db.prepare(`
          INSERT INTO product_price_history (id, product_id, exw_cost_eur, wholesale_price_eur, changed_by, note)
          VALUES (?, ?, ?, ?, ?, ?)
        `).run(
          this.dbService.uuid('pph'),
          id,
          Number(body.exw_cost_eur ?? existing.exw_cost_eur),
          Number(body.wholesale_price_eur ?? existing.wholesale_price_eur),
          actor?.full_name || 'System',
          body.price_note || 'Preisaktualisierung',
        );
      }
      this.dbService.logAudit(actor, 'product', id, 'update', `Artikel aktualisiert: ${existing.name}`, body);
    }
    return db.prepare('SELECT * FROM products WHERE id = ?').get(id);
  }

  @Delete(':id')
  remove(@Headers('authorization') auth: string | undefined, @Param('id') id: string) {
    const actor = this.dbService.requirePermission(auth, 'can_delete_master_data');
    this.dbService.db.prepare('DELETE FROM products WHERE id = ?').run(id);
    this.dbService.logAudit(actor, 'product', id, 'delete', `Artikel gelöscht: ${id}`);
    return { deleted: true, id };
  }
}
