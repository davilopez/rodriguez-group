import { Body, Controller, Get, Headers, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { DatabaseService, ROLE_DEFAULT_PERMISSIONS } from '../database/database.service';

@Controller('users')
export class UsersController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get()
  findAll(@Headers('authorization') auth?: string) {
    this.dbService.requireSessionUser(auth);
    const rows = this.dbService.db
      .prepare(`
        SELECT id, email, full_name, role, preferred_language, permissions_json, is_active, created_at
        FROM users
        ORDER BY CASE role WHEN 'admin' THEN 1 WHEN 'commercial_admin' THEN 2 ELSE 3 END, full_name ASC
      `)
      .all();
    return rows.map((u: any) => ({
      id: u.id,
      email: u.email,
      full_name: u.full_name,
      role: u.role,
      preferred_language: u.preferred_language,
      is_active: Boolean(u.is_active),
      created_at: u.created_at,
      permissions: this.dbService.parsePermissions(u.permissions_json, u.role),
    }));
  }

  @Post()
  create(@Headers('authorization') auth: string | undefined, @Body() body: any) {
    const actor = this.dbService.requirePermission(auth, 'can_manage_users');
    const id = this.dbService.uuid('usr');
    const role = body.role || 'field_sales';
    const perms = body.permissions || ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.field_sales;
    const hash = this.dbService.hashPassword(body.password || 'rodriguez2026');

    this.dbService.db
      .prepare(`
        INSERT INTO users (id, email, full_name, role, preferred_language, permissions_json, password_hash)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        id,
        (body.email || '').trim().toLowerCase(),
        body.full_name,
        role,
        body.preferred_language === 'es' ? 'es' : 'de',
        JSON.stringify(perms),
        hash,
      );

    this.dbService.logAudit(actor, 'user', id, 'create', `Benutzer angelegt: ${body.full_name} (${role})`, {
      email: body.email,
      role,
    });

    return {
      id,
      email: body.email,
      full_name: body.full_name,
      role,
      preferred_language: body.preferred_language === 'es' ? 'es' : 'de',
      permissions: perms,
    };
  }

  @Patch(':id/permissions')
  updatePermissions(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const actor = this.dbService.requirePermission(auth, 'can_manage_users');
    const existing = this.dbService.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('User not found');

    const role = body.role || existing.role;
    const currentPerms = this.dbService.parsePermissions(existing.permissions_json, existing.role);
    const nextPerms = body.permissions ? { ...currentPerms, ...body.permissions } : currentPerms;
    const lang = body.preferred_language || existing.preferred_language;

    this.dbService.db
      .prepare('UPDATE users SET role = ?, preferred_language = ?, permissions_json = ? WHERE id = ?')
      .run(role, lang, JSON.stringify(nextPerms), id);

    this.dbService.logAudit(
      actor,
      'user',
      id,
      'permission_change',
      `Berechtigungen für ${existing.full_name} aktualisiert`,
      { role, preferred_language: lang, permissions: nextPerms },
    );

    return {
      id,
      email: existing.email,
      full_name: existing.full_name,
      role,
      preferred_language: lang,
      permissions: nextPerms,
    };
  }
}
