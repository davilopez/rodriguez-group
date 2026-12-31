import { Body, Controller, Delete, Get, Headers, NotFoundException, Param, Patch, Post, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('orders')
export class OrdersController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(@Query('status') status?: string, @Query('client_id') clientId?: string, @Query('q') q?: string) {
    const db = this.dbService.db;
    let sql = `
      SELECT o.*, c.name as client_name, c.parent_group, c.min_shelf_life_pct,
        (SELECT COUNT(*) FROM order_items oi WHERE oi.order_id = o.id) as line_count
      FROM orders o
      JOIN clients c ON c.id = o.client_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (status && status !== 'all') {
      sql += ' AND o.status = ?';
      params.push(status);
    }
    if (clientId && clientId !== 'all') {
      sql += ' AND o.client_id = ?';
      params.push(clientId);
    }
    if (q) {
      sql += ' AND (LOWER(o.order_number) LIKE ? OR LOWER(o.edi_po_reference) LIKE ? OR LOWER(c.name) LIKE ?)';
      const like = `%${q.toLowerCase()}%`;
      params.push(like, like, like);
    }
    sql += ' ORDER BY o.order_date DESC, o.created_at DESC';
    return db.prepare(sql).all(...params);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    const db = this.dbService.db;
    const order = db
      .prepare(`
        SELECT o.*, c.name as client_name, c.parent_group, c.gln_code, c.payment_terms, c.rebate_pct, c.min_shelf_life_pct
        FROM orders o
        JOIN clients c ON c.id = o.client_id
        WHERE o.id = ?
      `)
      .get(id);
    if (!order) throw new NotFoundException('Order not found');

    const items = db
      .prepare(`
        SELECT oi.*, p.sku, p.gtin, p.name as product_name, p.units_per_case, p.cases_per_pallet,
               pr.name as provider_name, l.lot_number, l.bbd_date
        FROM order_items oi
        JOIN products p ON p.id = oi.product_id
        JOIN providers pr ON pr.id = p.provider_id
        LEFT JOIN lots l ON l.id = oi.lot_id
        WHERE oi.order_id = ?
      `)
      .all(id);

    const shipments = db
      .prepare('SELECT * FROM shipments WHERE order_id = ? ORDER BY departure_date DESC')
      .all(id);

    const deliveries = db
      .prepare('SELECT * FROM order_deliveries WHERE order_id = ? ORDER BY delivery_date DESC')
      .all(id);

    const creditNotes = db
      .prepare('SELECT * FROM credit_notes WHERE order_id = ? ORDER BY created_at DESC')
      .all(id);

    return { ...order, items, shipments, deliveries, credit_notes: creditNotes };
  }

  @Post()
  create(@Headers('authorization') auth: string | undefined, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(body.client_id);
    if (!client) throw new NotFoundException('Client not found');

    const id = this.dbService.uuid('ord');
    const seq = db.prepare('SELECT COUNT(*) as c FROM orders').get().c + 1041;
    const orderNumber = body.order_number || `RG-2026-${seq}`;
    const items: any[] = Array.isArray(body.items) ? body.items : [];
    const firstProd = items[0] ? db.prepare('SELECT * FROM products WHERE id = ?').get(items[0].product_id) : null;

    // Auto-detect business model from commercial_agreements if not explicitly overridden
    let agreement: any = null;
    if (firstProd) {
      agreement =
        db
          .prepare(
            'SELECT * FROM commercial_agreements WHERE provider_id = ? AND client_id = ? AND product_id = ? AND is_active = 1 LIMIT 1',
          )
          .get(firstProd.provider_id, client.id, firstProd.id) ||
        db
          .prepare(
            'SELECT * FROM commercial_agreements WHERE provider_id = ? AND client_id = ? AND product_id IS NULL AND is_active = 1 LIMIT 1',
          )
          .get(firstProd.provider_id, client.id);
    }

    const businessModel =
      body.business_model || agreement?.business_model || 'direct_sale';
    const freightEur = businessModel === 'commission' ? 0 : Number(body.freight_eur ?? 1200);
    const rebatePct = businessModel === 'commission' ? 0 : Number(body.rebate_pct ?? client.rebate_pct ?? 3.0);
    const commissionRate = Number(
      body.commission_rate ?? agreement?.commission_rate ?? (businessModel === 'commission' ? 5.0 : 3.0),
    );
    const repId = body.rep_id || agreement?.rep_id || client.assigned_rep_id || actor?.id || null;
    const repCommissionPct = Number(body.rep_commission_pct ?? agreement?.rep_commission_pct ?? 1.0);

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
        lot_id: it.lot_id || null,
        cases_qty: casesQty,
        unit_price_eur: unitPrice,
        unit_cost_eur: +unitCost.toFixed(2),
        line_total_eur: lineTotal,
        line_margin_eur: +(lineTotal - lineCost).toFixed(2),
        pallets,
      });
    }

    const rebateEur = +(subtotal * (rebatePct / 100)).toFixed(2);
    const totalEur = +(subtotal - rebateEur).toFixed(2);
    // Both Warenverkauf (upon arrival) and Provisionsgeschäft earn a producer commission
    const commissionEur = +(totalEur * (commissionRate / 100)).toFixed(2);
    const repCommissionEur = +(totalEur * (repCommissionPct / 100)).toFixed(2);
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
          docs_cmr, docs_invoice, docs_packing_list, docs_sanitary,
          business_model, commission_eur, rep_id, rep_commission_eur, payment_status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        orderNumber,
        body.edi_po_reference || `EDI-${seq}`,
        client.id,
        body.status || 'confirmed',
        body.incoterms || 'DDP',
        body.order_date || new Date().toISOString().slice(0, 10),
        body.requested_delivery_date || new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
        body.delivery_dc || client.delivery_dc || client.city,
        body.temp_regime || 'ambient',
        +subtotal.toFixed(2),
        freightEur,
        rebateEur,
        totalEur,
        businessModel === 'commission' ? 0 : +costTotal.toFixed(2),
        marginEur,
        marginPct,
        +totalPallets.toFixed(1),
        1, 1, 1, body.docs_sanitary ? 1 : 0,
        businessModel,
        commissionEur,
        repId,
        repCommissionEur,
        'open',
        body.notes || null,
      );

      const insItem = db.prepare(`
        INSERT INTO order_items (
          id, order_id, product_id, lot_id, cases_qty, unit_price_eur, unit_cost_eur,
          line_total_eur, line_margin_eur, pallets
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      for (const pi of preparedItems) {
        insItem.run(
          pi.id, id, pi.product_id, pi.lot_id, pi.cases_qty,
          pi.unit_price_eur, pi.unit_cost_eur, pi.line_total_eur, pi.line_margin_eur, pi.pallets,
        );
      }
      db.exec('COMMIT;');
      this.dbService.logAudit(
        actor,
        'order',
        id,
        'create',
        `Auftrag ${orderNumber} (${businessModel === 'commission' ? 'Vermittlung' : 'Direktverkauf'}) angelegt`,
        { client_id: client.id, total_eur: totalEur, business_model: businessModel },
      );
    } catch (e) {
      db.exec('ROLLBACK;');
      throw e;
    }

    return this.findOne(id);
  }

  @Patch(':id')
  update(@Headers('authorization') auth: string | undefined, @Param('id') id: string, @Body() body: any) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const existing = db.prepare('SELECT id, order_number FROM orders WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('Order not found');
    const fields = [
      'status', 'incoterms', 'requested_delivery_date', 'delivery_dc', 'temp_regime',
      'docs_cmr', 'docs_invoice', 'docs_packing_list', 'docs_sanitary', 'business_model',
      'producer_delivery_note_ref', 'producer_invoice_ref', 'payment_status', 'notes',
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
      db.prepare(`UPDATE orders SET ${updates.join(', ')} WHERE id = ?`).run(...values, id);
      this.dbService.logAudit(actor, 'order', id, 'update', `Auftrag ${existing.order_number} aktualisiert`, body);
    }
    return this.findOne(id);
  }

  @Post(':id/forward-producer')
  forwardToProducer(@Headers('authorization') auth: string | undefined, @Param('id') id: string) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) throw new NotFoundException('Order not found');

    const now = new Date().toISOString();
    const rgLsRef =
      order.business_model === 'direct_sale'
        ? order.rg_delivery_note_ref || `RG-LS-${order.order_number.slice(-4)}`
        : order.rg_delivery_note_ref;

    db.prepare(
      "UPDATE orders SET producer_forwarded_at = ?, rg_delivery_note_ref = ?, status = CASE WHEN status = 'draft' THEN 'confirmed' ELSE status END, updated_at = datetime('now') WHERE id = ?",
    ).run(now, rgLsRef, id);

    this.dbService.logAudit(
      actor,
      'order',
      id,
      'update',
      `Auftrag ${order.order_number} an Produzent weitergeleitet${rgLsRef ? ` (Lieferschein ${rgLsRef})` : ''}`,
    );

    return this.findOne(id);
  }

  @Post(':id/deliveries')
  addDelivery(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) throw new NotFoundException('Order not found');

    const delId = this.dbService.uuid('del');
    const ordered = Number(body.ordered_cases || 0);
    const delivered = Number(body.delivered_cases || 0);
    const variance = delivered - ordered;
    const isPartial = body.is_partial || (ordered > 0 && delivered < ordered) ? 1 : 0;
    const delNum = body.delivery_number || `DEL-${Date.now().toString().slice(-5)}`;

    db.prepare(`
      INSERT INTO order_deliveries (
        id, order_id, delivery_number, rg_delivery_note_ref, producer_delivery_note_ref,
        delivery_date, ordered_cases, delivered_cases, variance_cases, is_partial, delay_days, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      delId,
      id,
      delNum,
      body.rg_delivery_note_ref || order.rg_delivery_note_ref || null,
      body.producer_delivery_note_ref || null,
      body.delivery_date || new Date().toISOString().slice(0, 10),
      ordered,
      delivered,
      variance,
      isPartial,
      Number(body.delay_days || 0),
      isPartial ? 'partial' : 'delivered',
      body.notes || null,
    );

    if (body.producer_delivery_note_ref) {
      db.prepare('UPDATE orders SET producer_delivery_note_ref = ? WHERE id = ?').run(
        body.producer_delivery_note_ref,
        id,
      );
    }

    this.dbService.logAudit(
      actor,
      'order_delivery',
      delId,
      'create',
      `${isPartial ? 'Teillieferung' : 'Auslieferung'} zu ${order.order_number}: ${delivered}/${ordered} Kartons (Abw. ${variance})`,
    );

    return this.findOne(id);
  }

  @Post(':id/credit-notes')
  addCreditNote(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const actor = this.dbService.getOptionalSessionUser(auth);
    const db = this.dbService.db;
    const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(id);
    if (!order) throw new NotFoundException('Order not found');

    const cnId = this.dbService.uuid('crn');
    const cnNum = `GS-2027-${Math.floor(1000 + Math.random() * 8999)}`;
    const amount = Math.abs(Number(body.amount_eur || 0));

    db.prepare(`
      INSERT INTO credit_notes (
        id, credit_number, order_id, client_id, reason, amount_eur, affects_commission, status, notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'issued', ?)
    `).run(
      cnId,
      cnNum,
      id,
      order.client_id,
      body.reason || 'Mengenabweichung / Gutschrift',
      amount,
      body.affects_commission === false ? 0 : 1,
      body.notes || null,
    );

    this.dbService.logAudit(
      actor,
      'credit_note',
      cnId,
      'create',
      `Gutschrift ${cnNum} über €${amount.toFixed(2)} zu Auftrag ${order.order_number}`,
    );

    return this.findOne(id);
  }

  @Delete(':id')
  remove(@Headers('authorization') auth: string | undefined, @Param('id') id: string) {
    const actor = this.dbService.requirePermission(auth, 'can_delete_master_data');
    this.dbService.db.prepare('DELETE FROM orders WHERE id = ?').run(id);
    this.dbService.logAudit(actor, 'order', id, 'delete', `Auftrag ${id} gelöscht`);
    return { deleted: true, id };
  }
}
