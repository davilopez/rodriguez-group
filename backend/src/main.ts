import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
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
