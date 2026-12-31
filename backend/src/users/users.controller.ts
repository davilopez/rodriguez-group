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
import { DatabaseService, ROLE_DEFAULT_PERMISSIONS } from '../database/database.service';

@Controller('users')
export class UsersController {
  constructor(private readonly dbService: DatabaseService) {}

  @Get('permissions')
  listPermissions(@Headers('authorization') auth?: string) {
    this.dbService.requireSessionUser(auth);
    return this.dbService.db
      .prepare('SELECT * FROM permission_definitions ORDER BY is_system DESC, created_at ASC')
      .all();
  }

  @Post('permissions')
  createPermission(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { perm_key?: string; label_de?: string; label_es?: string; description?: string },
  ) {
    const actor = this.dbService.requirePermission(auth, 'can_manage_users');
    const rawKey = (body.perm_key || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!rawKey) throw new BadRequestException('Permission key is required');
    if (!body.label_de && !body.label_es) {
      throw new BadRequestException('At least one label (DE or ES) is required');
    }

    const exists = this.dbService.db
      .prepare('SELECT perm_key FROM permission_definitions WHERE perm_key = ?')
      .get(rawKey);
    if (exists) throw new BadRequestException(`Permission "${rawKey}" already exists`);

    this.dbService.db
      .prepare(`
        INSERT INTO permission_definitions (perm_key, label_de, label_es, description, is_system)
        VALUES (?, ?, ?, ?, 0)
      `)
      .run(
        rawKey,
        body.label_de || body.label_es,
        body.label_es || body.label_de,
        body.description || null,
      );

    this.dbService.logAudit(
      actor,
      'permission',
      rawKey,
      'create',
      `Neue Berechtigung erstellt: ${rawKey} (${body.label_de || body.label_es})`,
    );

    return this.dbService.db
      .prepare('SELECT * FROM permission_definitions WHERE perm_key = ?')
      .get(rawKey);
  }

  @Delete('permissions/:key')
  deletePermission(
    @Headers('authorization') auth: string | undefined,
    @Param('key') key: string,
  ) {
    const actor = this.dbService.requirePermission(auth, 'can_manage_users');
    const existing = this.dbService.db
      .prepare('SELECT * FROM permission_definitions WHERE perm_key = ?')
      .get(key);
    if (!existing) throw new NotFoundException('Permission not found');
    if (existing.is_system) {
      throw new BadRequestException('Built-in system permissions cannot be deleted');
    }

    this.dbService.db.prepare('DELETE FROM permission_definitions WHERE perm_key = ?').run(key);
    this.dbService.logAudit(actor, 'permission', key, 'delete', `Berechtigung gelöscht: ${key}`);
    return { deleted: true, perm_key: key };
  }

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
    const email = (body.email || '').trim().toLowerCase();
    if (!email || !body.full_name) {
      throw new BadRequestException('Full name and email are required');
    }
    const existing = this.dbService.db
      .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
      .get(email);
    if (existing) throw new BadRequestException('A user with this email already exists');

    const id = this.dbService.uuid('usr');
    const role = body.role || 'field_sales';
    const basePerms = ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.field_sales;
    const perms = body.permissions ? { ...basePerms, ...body.permissions } : { ...basePerms };
    const hash = this.dbService.hashPassword(body.password || 'rodriguez2026');
    const lang = body.preferred_language === 'es' ? 'es' : 'de';

    this.dbService.db
      .prepare(`
        INSERT INTO users (id, email, full_name, role, preferred_language, permissions_json, password_hash, is_active)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(id, email, body.full_name.trim(), role, lang, JSON.stringify(perms), hash, body.is_active === false ? 0 : 1);

    this.dbService.logAudit(actor, 'user', id, 'create', `Benutzer angelegt: ${body.full_name} (${role})`, {
      email,
      role,
    });

    return {
      id,
      email,
      full_name: body.full_name.trim(),
      role,
      preferred_language: lang,
      is_active: body.is_active !== false,
      permissions: perms,
    };
  }

  @Patch(':id')
  updateUser(
    @Headers('authorization') auth: string | undefined,
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const actor = this.dbService.requirePermission(auth, 'can_manage_users');
    const existing = this.dbService.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('User not found');

    const fullName = body.full_name ? body.full_name.trim() : existing.full_name;
    const email = body.email ? body.email.trim().toLowerCase() : existing.email;
    const role = body.role || existing.role;
    const lang = body.preferred_language === 'es' || body.preferred_language === 'de'
      ? body.preferred_language
      : existing.preferred_language;
    const isActive = body.is_active !== undefined ? (body.is_active ? 1 : 0) : existing.is_active;

    const currentPerms = this.dbService.parsePermissions(existing.permissions_json, existing.role);
    const nextPerms = body.permissions ? { ...currentPerms, ...body.permissions } : currentPerms;

    if (body.password && String(body.password).trim().length >= 4) {
      const hash = this.dbService.hashPassword(String(body.password).trim());
      this.dbService.db
        .prepare(
          'UPDATE users SET full_name = ?, email = ?, role = ?, preferred_language = ?, is_active = ?, permissions_json = ?, password_hash = ? WHERE id = ?',
        )
        .run(fullName, email, role, lang, isActive, JSON.stringify(nextPerms), hash, id);
    } else {
      this.dbService.db
        .prepare(
          'UPDATE users SET full_name = ?, email = ?, role = ?, preferred_language = ?, is_active = ?, permissions_json = ? WHERE id = ?',
        )
        .run(fullName, email, role, lang, isActive, JSON.stringify(nextPerms), id);
    }

    this.dbService.logAudit(
      actor,
      'user',
      id,
      'update',
      `Benutzer aktualisiert: ${fullName} (${role})`,
      { email, role, preferred_language: lang, is_active: Boolean(isActive) },
    );

    return {
      id,
      email,
      full_name: fullName,
      role,
      preferred_language: lang,
      is_active: Boolean(isActive),
      permissions: nextPerms,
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
      is_active: Boolean(existing.is_active),
      permissions: nextPerms,
    };
  }

  @Delete(':id')
  remove(@Headers('authorization') auth: string | undefined, @Param('id') id: string) {
    const actor = this.dbService.requirePermission(auth, 'can_manage_users');
    if (actor.id === id) {
      throw new BadRequestException('You cannot delete your own account');
    }
    const existing = this.dbService.db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!existing) throw new NotFoundException('User not found');

    this.dbService.db.prepare('DELETE FROM users WHERE id = ?').run(id);
    this.dbService.logAudit(actor, 'user', id, 'delete', `Benutzer gelöscht: ${existing.full_name} (${existing.email})`);
    return { deleted: true, id };
  }
}
