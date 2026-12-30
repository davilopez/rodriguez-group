import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Patch,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import { DatabaseService } from '../database/database.service';

@Controller('auth')
export class AuthController {
  constructor(private readonly dbService: DatabaseService) {}

  private extractToken(authHeader?: string): string | null {
    if (!authHeader) return null;
    const m = authHeader.match(/^Bearer\s+(.+)$/i);
    return m ? m[1].trim() : null;
  }

  private getSessionUser(authHeader?: string) {
    const token = this.extractToken(authHeader);
    if (!token) throw new UnauthorizedException('Authentication required');
    const row = this.dbService.db
      .prepare(`
        SELECT u.id, u.email, u.full_name, u.role, u.preferred_language, s.expires_at
        FROM sessions s
        JOIN users u ON u.id = s.user_id
        WHERE s.token = ? AND u.is_active = 1
      `)
      .get(token);
    if (!row) throw new UnauthorizedException('Invalid or expired session');
    if (new Date(row.expires_at).getTime() < Date.now()) {
      this.dbService.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
      throw new UnauthorizedException('Session expired');
    }
    return {
      token,
      user: {
        id: row.id,
        email: row.email,
        full_name: row.full_name,
        role: row.role,
        preferred_language: row.preferred_language,
      },
    };
  }

  @Post('login')
  login(@Body() body: { email?: string; password?: string }) {
    const email = (body.email || '').trim().toLowerCase();
    const password = body.password || '';
    if (!email || !password) {
      throw new BadRequestException('Email and password are required');
    }

    const user = this.dbService.db
      .prepare('SELECT * FROM users WHERE LOWER(email) = ? AND is_active = 1')
      .get(email);
    if (!user || !this.dbService.verifyPassword(password, user.password_hash)) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    this.dbService.db
      .prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)')
      .run(token, user.id, expiresAt);

    return {
      token,
      user: {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        preferred_language: user.preferred_language,
      },
    };
  }

  @Get('me')
  me(@Headers('authorization') auth?: string) {
    const { user } = this.getSessionUser(auth);
    return { user };
  }

  @Patch('me/language')
  updateLanguage(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { preferred_language?: string },
  ) {
    const { user } = this.getSessionUser(auth);
    const lang = body.preferred_language;
    if (lang !== 'es' && lang !== 'de') {
      throw new BadRequestException('Language must be "es" or "de"');
    }
    this.dbService.db
      .prepare('UPDATE users SET preferred_language = ? WHERE id = ?')
      .run(lang, user.id);
    return {
      user: {
        ...user,
        preferred_language: lang,
      },
    };
  }

  @Post('logout')
  logout(@Headers('authorization') auth?: string) {
    const token = this.extractToken(auth);
    if (token) {
      this.dbService.db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    }
    return { ok: true };
  }
}
