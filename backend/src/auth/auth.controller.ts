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
        permissions: this.dbService.parsePermissions(user.permissions_json, user.role),
      },
    };
  }

  @Get('me')
  me(@Headers('authorization') auth?: string) {
    const user = this.dbService.requireSessionUser(auth);
    return { user };
  }

  @Patch('me/language')
  updateLanguage(
    @Headers('authorization') auth: string | undefined,
    @Body() body: { preferred_language?: string },
  ) {
    const user = this.dbService.requireSessionUser(auth);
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
    if (auth) {
      const m = auth.match(/^Bearer\s+(.+)$/i);
      if (m) {
        this.dbService.db.prepare('DELETE FROM sessions WHERE token = ?').run(m[1].trim());
      }
    }
    return { ok: true };
  }
}
