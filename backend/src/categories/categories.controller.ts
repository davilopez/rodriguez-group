import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('categories')
export class CategoriesController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll() {
    return this.dbService.db
      .prepare(`
        SELECT c.*,
          (SELECT COUNT(*) FROM products p WHERE p.category = c.name_de OR p.category = c.name_es) as products_count
        FROM product_categories c
        ORDER BY c.sort_order ASC, c.name_de ASC
      `)
      .all();
  }

  @Post()
  create(@Headers('authorization') auth: string | undefined, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const nameDe = (body.name_de || '').trim();
    const nameEs = (body.name_es || nameDe).trim();
    if (!nameDe) throw new BadRequestException('name_de is required');

    const slug = (body.slug || nameDe)
      .toLowerCase()
      .replace(/ä/g, 'ae')
      .replace(/ö/g, 'oe')
      .replace(/ü/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');

    const id = this.dbService.uuid('cat');
    const maxOrder = this.dbService.db
      .prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM product_categories')
      .get().m;

    this.dbService.db
      .prepare(`
        INSERT INTO product_categories (
          id, slug, name_de, name_es, subcategories_de, subcategories_es,
          description_de, description_es, sort_order, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
      `)
      .run(
        id,
        `${slug}-${id.slice(-3)}`,
        nameDe,
        nameEs,
        body.subcategories_de || null,
        body.subcategories_es || null,
        body.description_de || null,
        body.description_es || null,
        Number(body.sort_order ?? maxOrder + 1),
      );

    this.dbService.logAudit(actor, 'category', id, 'create', `Warengruppe angelegt: ${nameDe}`);
    return this.dbService.db.prepare('SELECT * FROM product_categories WHERE id = ?').get(id);
  }

  @Patch(':id')
  update(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const existing = this.dbService.db
      .prepare('SELECT * FROM product_categories WHERE id = ?')
      .get(id);
    if (!existing) throw new NotFoundException('Category not found');

    const fields = [
      'name_de',
      'name_es',
      'subcategories_de',
      'subcategories_es',
      'description_de',
      'description_es',
      'sort_order',
      'is_active',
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
        .prepare(`UPDATE product_categories SET ${updates.join(', ')} WHERE id = ?`)
        .run(...values, id);

      if (body.name_de && body.name_de !== existing.name_de) {
        this.dbService.db
          .prepare('UPDATE products SET category = ? WHERE category = ?')
          .run(body.name_de, existing.name_de);
      }

      this.dbService.logAudit(
        actor,
        'category',
        id,
        'update',
        `Warengruppe aktualisiert: ${body.name_de || existing.name_de}`,
        body,
      );
    }
    return this.dbService.db.prepare('SELECT * FROM product_categories WHERE id = ?').get(id);
  }

  @Delete(':id')
  remove(@Headers('authorization') auth: string | undefined, @Param('id') id: string) {
    const actor = this.dbService.requirePermission(auth, 'can_delete_master_data');
    const existing = this.dbService.db
      .prepare('SELECT * FROM product_categories WHERE id = ?')
      .get(id);
    if (!existing) throw new NotFoundException('Category not found');
    this.dbService.db.prepare('DELETE FROM product_categories WHERE id = ?').run(id);
    this.dbService.logAudit(
      actor,
      'category',
      id,
      'delete',
      `Warengruppe gelöscht: ${existing.name_de}`,
    );
    return { deleted: true, id };
  }
}
