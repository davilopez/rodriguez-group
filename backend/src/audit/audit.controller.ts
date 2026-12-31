import { Controller, Get, Headers, Query } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

@Controller('audit')
export class AuditController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(
    @Headers('authorization') auth?: string,
    @Query('entity_type') entityType?: string,
    @Query('limit') limit?: string,
  ) {
    this.dbService.requireSessionUser(auth);
    const max = Math.min(200, Math.max(10, Number(limit || 80)));
    let sql = 'SELECT * FROM audit_logs WHERE 1=1';
    const params: any[] = [];
    if (entityType && entityType !== 'all') {
      sql += ' AND entity_type = ?';
      params.push(entityType);
    }
    sql += ' ORDER BY created_at DESC LIMIT ?';
    params.push(max);
    return this.dbService.db.prepare(sql).all(...params);
  }
}
