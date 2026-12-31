import { BadRequestException, Body, Controller, Get, Headers, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('inbox')
export class InboxController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(@Query('status') status?: string) {
    const db = this.dbService.db;
    let sql = `
      SELECT i.*, c.name as detected_client_name, dup.order_number as duplicate_order_number
      FROM order_inbox i
      LEFT JOIN clients c ON c.id = i.detected_client_id
      LEFT JOIN orders dup ON dup.id = i.duplicate_order_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (status && status !== 'all') {
      sql += ' AND i.status = ?';
      params.push(status);
    }
    sql += ' ORDER BY CASE i.status WHEN \'pending_review\' THEN 1 ELSE 2 END, i.received_at DESC';
    return db.prepare(sql).all(...params).map((r: any) => ({
      ...r,
      parsed: (() => {
        try {
          return JSON.parse(r.parsed_json);
        } catch {
          return {};
        }
      })(),
    }));
  }

  /**
   * Smart automated parser for incoming Email / PDF text / CSV-Excel order sheets.
   * Extracts Client (by GLN / name / sender), PO reference, Fixtermin date,
   * line items (by GTIN, SKU, or product name), auto-detects Business Model
   * (direct_sale vs commission), and checks for duplicate POs.
   */
  @Post('ingest')
  ingest(
    @Headers('authorization') auth: string | undefined,
    @Body()
    body: {
      source_type?: string;
      sender_email?: string;
      subject?: string;
      filename?: string;
      raw_text?: string;
    },
  ) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const raw = (body.raw_text || '').trim();
    if (!raw) throw new BadRequestException('raw_text is required');

    const db = this.dbService.db;
    const textLower = `${body.subject || ''}\n${body.sender_email || ''}\n${raw}`.toLowerCase();

    // 1. Detect Client by GLN, name, or parent group
    const clients = db.prepare('SELECT * FROM clients').all();
    let matchedClient: any = null;
    for (const c of clients) {
      if (c.gln_code && raw.includes(c.gln_code)) {
        matchedClient = c;
        break;
      }
      const nameKey = c.name.toLowerCase();
      if (textLower.includes(nameKey)) {
        matchedClient = c;
        break;
      }
    }
    if (!matchedClient) {
      for (const c of clients) {
        const groupFirst = c.parent_group.toLowerCase().split(' ')[0];
        if (groupFirst.length >= 4 && textLower.includes(groupFirst)) {
          matchedClient = c;
          break;
        }
      }
    }

    // 2. Detect PO Number
    const poMatch =
      raw.match(/(?:PO|Bestellnummer|Bestellung|Order\s*#?)[\s:]+([A-Z0-9][A-Z0-9\-/]{3,24})/i) ||
      raw.match(/\b((?:EDK|REWE|KFL|ALDI|MTR)-[A-Z0-9\-]{3,20})\b/i);
    const detectedPo = poMatch ? poMatch[1].trim() : `PO-${Date.now().toString().slice(-6)}`;

    // 3. Detect Delivery Date (ISO YYYY-MM-DD or German DD.MM.YYYY)
    let detectedDate = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10);
    const isoMatch = raw.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    const deMatch = raw.match(/\b(\d{2})\.(\d{2})\.(20\d{2})\b/);
    if (isoMatch) {
      detectedDate = isoMatch[1];
    } else if (deMatch) {
      detectedDate = `${deMatch[3]}-${deMatch[2]}-${deMatch[1]}`;
    }

    // 4. Detect Line Items (match GTIN, SKU, or distinctive product keywords)
    const products = db
      .prepare(`
        SELECT p.*, pr.name as provider_name
        FROM products p
        JOIN providers pr ON pr.id = p.provider_id
      `)
      .all();

    const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const detectedItems: any[] = [];
    const seenProdIds = new Set<string>();

    for (const line of lines) {
      const lLower = line.toLowerCase();
      let found: any = null;
      for (const p of products) {
        if (p.gtin && line.includes(p.gtin)) {
          found = p;
          break;
        }
        if (p.sku && lLower.includes(p.sku.toLowerCase())) {
          found = p;
          break;
        }
      }
      if (!found) {
        for (const p of products) {
          const keywords = [p.name, p.spanish_name || '']
            .join(' ')
            .toLowerCase()
            .split(/[^a-zäöüßáéíóúñ0-9]+/)
            .filter((w) => w.length >= 5 && !['extra', 'virgin', 'olive', 'sliced', 'fresh'].includes(w));
          if (keywords.some((kw) => lLower.includes(kw))) {
            found = p;
            break;
          }
        }
      }
      if (found && !seenProdIds.has(found.id)) {
        seenProdIds.add(found.id);
        const qtyMatch =
          line.match(/(\d+)\s*(?:kartons?|cases?|cs|colli|kisten|stk)/i) ||
          line.match(/[;|,]\s*(\d{1,4})\s*[;|,]/);
        const qty = qtyMatch ? Math.max(1, Number(qtyMatch[1])) : 60;
        detectedItems.push({
          product_id: found.id,
          sku: found.sku,
          product_name: found.name,
          provider_id: found.provider_id,
          provider_name: found.provider_name,
          cases_qty: qty,
          unit_price_eur: found.wholesale_price_eur,
        });
      }
    }

    // 5. Auto-detect Business Model from commercial_agreements
    let detectedModel: 'direct_sale' | 'commission' = 'direct_sale';
    let commissionRate = 0;
    if (matchedClient && detectedItems[0]) {
      const first = detectedItems[0];
      const agr =
        db
          .prepare(
            'SELECT * FROM commercial_agreements WHERE provider_id = ? AND client_id = ? AND product_id = ? AND is_active = 1 LIMIT 1',
          )
          .get(first.provider_id, matchedClient.id, first.product_id) ||
        db
          .prepare(
            'SELECT * FROM commercial_agreements WHERE provider_id = ? AND client_id = ? AND product_id IS NULL AND is_active = 1 LIMIT 1',
          )
          .get(first.provider_id, matchedClient.id);
      if (agr) {
        detectedModel = agr.business_model;
        commissionRate = Number(agr.commission_rate || 0);
      }
    }

    // 6. Duplicate PO check
    const dupOrder = db
      .prepare('SELECT id, order_number FROM orders WHERE LOWER(edi_po_reference) = LOWER(?) LIMIT 1')
      .get(detectedPo);

    const id = this.dbService.uuid('inb');
    const parsed = {
      client_id: matchedClient?.id || null,
      client_name: matchedClient?.name || 'Unbekannter Kunde',
      po_ref: detectedPo,
      delivery_date: detectedDate,
      delivery_dc: matchedClient?.delivery_dc || matchedClient?.city || '',
      business_model: detectedModel,
      commission_rate: commissionRate,
      items: detectedItems,
    };

    db.prepare(`
      INSERT INTO order_inbox (
        id, source_type, sender_email, subject, filename, raw_text, parsed_json,
        detected_client_id, detected_po_ref, detected_delivery_date,
        detected_business_model, is_duplicate, duplicate_order_id, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending_review')
    `).run(
      id,
      body.source_type || 'email',
      body.sender_email || 'orders@rodriguez-group.de',
      body.subject || `Eingehende Bestellung ${detectedPo}`,
      body.filename || `${detectedPo}.pdf`,
      raw,
      JSON.stringify(parsed),
      matchedClient?.id || null,
      detectedPo,
      detectedDate,
      detectedModel,
      dupOrder ? 1 : 0,
      dupOrder?.id || null,
    );

    this.dbService.logAudit(
      actor,
      'order_inbox',
      id,
      'create',
      `Bestellung eingelesen: ${detectedPo} (${detectedItems.length} Pos., ${detectedModel}${dupOrder ? ' · DUPLIKAT' : ''})`,
    );

    return {
      id,
      detected_client_id: matchedClient?.id || null,
      detected_po_ref: detectedPo,
      detected_delivery_date: detectedDate,
      detected_business_model: detectedModel,
      is_duplicate: Boolean(dupOrder),
      duplicate_order_number: dupOrder?.order_number || null,
      parsed,
    };
  }

  /**
   * Confirms a reviewed inbox entry (with optional manual corrections)
   * and converts it into a real order in `orders` + `order_items`.
   */
  @Post(':id/confirm')
  confirm(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const item = db.prepare('SELECT * FROM order_inbox WHERE id = ?').get(id);
    if (!item) throw new NotFoundException('Inbox item not found');

    const parsed = JSON.parse(item.parsed_json || '{}');
    const clientId = body.client_id || parsed.client_id || item.detected_client_id;
    const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(clientId);
    if (!client) throw new BadRequestException('Please select a valid client before confirming');

    const poRef = body.po_ref || parsed.po_ref || item.detected_po_ref;
    const deliveryDate = body.delivery_date || parsed.delivery_date || item.detected_delivery_date;
    const businessModel = body.business_model || parsed.business_model || item.detected_business_model || 'direct_sale';
    const items: any[] = Array.isArray(body.items) ? body.items : parsed.items || [];
    if (items.length === 0) throw new BadRequestException('At least one product line is required');

    const orderId = this.dbService.uuid('ord');
    const seq = db.prepare('SELECT COUNT(*) as c FROM orders').get().c + 2010;
    const orderNumber = `RG-2027-${seq}`;

    let subtotal = 0;
    let costTotal = 0;
    let totalPallets = 0;
    const preparedItems: any[] = [];

    for (const it of items) {
      const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(it.product_id);
      if (!prod) continue;
      const casesQty = Math.max(1, Number(it.cases_qty || 1));
      const unitPrice = Number(it.unit_price_eur ?? prod.wholesale_price_eur);
      const unitCost = Number(prod.exw_cost_eur) + Number(prod.freight_cost_eur);
      const lineTotal = +(casesQty * prod.units_per_case * unitPrice).toFixed(2);
      const lineCost = +(casesQty * prod.units_per_case * unitCost).toFixed(2);
      const pallets = +(casesQty / prod.cases_per_pallet).toFixed(2);

      subtotal += lineTotal;
      costTotal += lineCost;
      totalPallets += pallets;

      preparedItems.push({
        id: this.dbService.uuid('oit'),
        product_id: prod.id,
        cases_qty: casesQty,
        unit_price_eur: unitPrice,
        unit_cost_eur: +unitCost.toFixed(2),
        line_total_eur: lineTotal,
        line_margin_eur: +(lineTotal - lineCost).toFixed(2),
        pallets,
      });
    }

    const freightEur = businessModel === 'commission' ? 0 : 1200;
    const rebatePct = businessModel === 'commission' ? 0 : Number(client.rebate_pct || 3.0);
    const rebateEur = +(subtotal * (rebatePct / 100)).toFixed(2);
    const totalEur = +(subtotal - rebateEur).toFixed(2);
    const commRate = Number(
      body.commission_rate ?? parsed.commission_rate ?? (businessModel === 'commission' ? 5.0 : 3.0),
    );
    const commissionEur = +(totalEur * (commRate / 100)).toFixed(2);
    const repCommissionEur = +(totalEur * 0.01).toFixed(2);
    const marginEur =
      businessModel === 'commission'
        ? commissionEur
        : +(totalEur - costTotal - freightEur + commissionEur).toFixed(2);
    const marginPct = totalEur > 0 ? +((marginEur / totalEur) * 100).toFixed(1) : 0;

    db.exec('BEGIN TRANSACTION;');
    try {
      db.prepare(`
        INSERT INTO orders (
          id, order_number, edi_po_reference, client_id, status, incoterms,
          order_date, requested_delivery_date, delivery_dc, temp_regime,
          subtotal_eur, freight_eur, rebate_eur, total_eur, cost_total_eur,
          margin_eur, margin_pct, total_pallets,
          business_model, commission_eur, rep_id, rep_commission_eur,
          payment_status, original_document_name, notes
        ) VALUES (?, ?, ?, ?, 'confirmed', 'DDP', date('now'), ?, ?, 'chilled', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)
      `).run(
        orderId,
        orderNumber,
        poRef,
        client.id,
        deliveryDate,
        client.delivery_dc || client.city,
        +subtotal.toFixed(2),
        freightEur,
        rebateEur,
        totalEur,
        businessModel === 'commission' ? 0 : +costTotal.toFixed(2),
        marginEur,
        marginPct,
        +totalPallets.toFixed(1),
        businessModel,
        commissionEur,
        client.assigned_rep_id || actor?.id || null,
        repCommissionEur,
        item.filename || null,
        `Aus Bestelleingang übernommen (${item.filename || item.subject})`,
      );

      const insItem = db.prepare(`
        INSERT INTO order_items (
          id, order_id, product_id, lot_id, cases_qty, unit_price_eur, unit_cost_eur,
          line_total_eur, line_margin_eur, pallets
        ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)
      `);
      for (const pi of preparedItems) {
        insItem.run(
          pi.id, orderId, pi.product_id, pi.cases_qty,
          pi.unit_price_eur, pi.unit_cost_eur, pi.line_total_eur, pi.line_margin_eur, pi.pallets,
        );
      }

      db.prepare(
        "UPDATE order_inbox SET status = 'confirmed', created_order_id = ? WHERE id = ?",
      ).run(orderId, id);

      db.exec('COMMIT;');
      this.dbService.logAudit(
        actor,
        'order',
        orderId,
        'create',
        `Posteingang ${poRef} bestätigt → Auftrag ${orderNumber} (${businessModel})`,
        { inbox_id: id, total_eur: totalEur },
      );
    } catch (err) {
      db.exec('ROLLBACK;');
      throw err;
    }

    return { confirmed: true, order_id: orderId, order_number: orderNumber };
  }

  @Post(':id/reject')
  reject(@Headers('authorization') auth: string | undefined, @Param('id') id: string) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    this.dbService.db.prepare("UPDATE order_inbox SET status = 'rejected' WHERE id = ?").run(id);
    this.dbService.logAudit(actor, 'order_inbox', id, 'update', `Bestelleingang abgelehnt / verworfen`);
    return { rejected: true, id };
  }
}
