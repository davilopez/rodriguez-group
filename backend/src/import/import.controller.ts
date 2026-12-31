import { BadRequestException, Body, Controller, Headers, Param, Post } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('import')
export class ImportController {
  constructor(private readonly dbService: DatabaseService) {}

  private parseCsv(csvText: string): Array<Record<string, string>> {
    const lines = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 2) return [];
    const sep = lines[0].includes(';') ? ';' : ',';
    const headers = lines[0].split(sep).map((h) => h.trim().toLowerCase().replace(/^"|"$/g, ''));
    return lines.slice(1).map((line) => {
      const cols = line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ''));
      const row: Record<string, string> = {};
      headers.forEach((h, i) => {
        row[h] = cols[i] ?? '';
      });
      return row;
    });
  }

  @Post(':entity')
  importCsv(
    @Headers('authorization') auth: string | undefined,
    @Param('entity') entity: string,
    @Body() body: { csv?: string },
  ) {
    const actor = this.dbService.requirePermission(auth, 'can_edit_master_data');
    if (!body.csv) throw new BadRequestException('CSV content is required');
    const rows = this.parseCsv(body.csv);
    if (rows.length === 0) throw new BadRequestException('No data rows found in CSV');

    const db = this.dbService.db;
    let imported = 0;

    if (entity === 'clients') {
      const stmt = db.prepare(`
        INSERT INTO clients (
          id, name, parent_group, city, gln_code, customer_number, contact_name,
          contact_email, payment_terms, rebate_pct, min_shelf_life_pct, lifecycle_stage
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        if (!r.name) continue;
        stmt.run(
          this.dbService.uuid('cli'),
          r.name,
          r.parent_group || r.name,
          r.city || 'Düsseldorf',
          r.gln_code || null,
          r.customer_number || null,
          r.contact_name || null,
          r.contact_email || null,
          r.payment_terms || '30 days net',
          Number(r.rebate_pct || 3.0),
          Number(r.min_shelf_life_pct || 75),
          r.lifecycle_stage || 'lead',
        );
        imported++;
      }
    } else if (entity === 'providers') {
      const stmt = db.prepare(`
        INSERT INTO providers (
          id, name, region, tax_id, specialty, certifications, incoterms,
          sales_territory, commission_default_pct, contact_name, contact_email
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const r of rows) {
        if (!r.name) continue;
        stmt.run(
          this.dbService.uuid('prov'),
          r.name,
          r.region || 'España',
          r.tax_id || null,
          r.specialty || 'Lebensmittel',
          r.certifications || 'IFS Food',
          r.incoterms || 'FCA',
          r.sales_territory || 'DACH',
          Number(r.commission_default_pct || 5.0),
          r.contact_name || null,
          r.contact_email || null,
        );
        imported++;
      }
    } else {
      throw new BadRequestException('Supported import entities: clients, providers');
    }

    this.dbService.logAudit(
      actor,
      entity,
      'bulk-import',
      'import',
      `CSV-Import: ${imported} ${entity} importiert`,
      { count: imported },
    );

    return { imported, entity };
  }
}
