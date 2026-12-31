import 'reflect-metadata';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

function syncFrontendToHomedroid() {
  const sourceDir = path.resolve(__dirname, '..', 'public');
  if (!fs.existsSync(path.join(sourceDir, 'index.html'))) {
    return;
  }

  const candidateParents = ['/mnt/homedroid', '/data/user/0/dev.homedroid/files/home'];
  for (const parent of candidateParents) {
    if (!fs.existsSync(parent)) continue;
    const targetDir = path.join(parent, 'www-rodriguez-group');
    try {
      fs.mkdirSync(targetDir, { recursive: true });
      for (const entry of fs.readdirSync(targetDir)) {
        fs.rmSync(path.join(targetDir, entry), { recursive: true, force: true });
      }
      fs.cpSync(sourceDir, targetDir, { recursive: true });
      console.log(`Synced frontend bundle from ${sourceDir} to ${targetDir}`);
    } catch (err) {
      console.warn(`Could not sync frontend to ${targetDir}:`, err);
    }
  }
}

async function bootstrap() {
  syncFrontendToHomedroid();

  const app = await NestFactory.create(AppModule);
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: true,
    credentials: true,
  });

  const port = Number(process.env.PORT || 8001);
  const host = process.env.HOST || '127.0.0.1';
  await app.listen(port, host);
  console.log(`Rodriguez Group CRM API listening on http://${host}:${port}/api`);
}

bootstrap();
