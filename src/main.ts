import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { basicAuth } from './common/middleware/basic-auth.middleware';
import { createValidationPipe } from './common/pipes/validation.pipe';
import { AppConfig } from './config/app-config.service';
import { createSql } from './database/create-sql';
import { migrate } from './database/migrator';
import { seed } from './database/seeds/seed';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const config = app.get(AppConfig);
  const logger = app.get(Logger);
  app.useLogger(logger);

  app.set('trust proxy', config.get('TRUST_PROXY_HOPS'));
  app.disable('x-powered-by');

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'"],
        },
      },
      hsts: config.isProduction,
      referrerPolicy: { policy: 'no-referrer' },
    }),
  );
  app.use(cookieParser());
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(createValidationPipe());
  app.enableShutdownHooks();

  if (config.get('SWAGGER_ENABLED')) {
    app.use(
      ['/api/docs', '/api/docs-json', '/api/docs-yaml'],
      basicAuth(config.get('SWAGGER_USER')!, config.get('SWAGGER_PASSWORD')!),
    );
    const document = SwaggerModule.createDocument(
      app,
      new DocumentBuilder()
        .setTitle('User & Role Management API')
        .setVersion('1.0')
        .addCookieAuth('__Host-urm_sid')
        .build(),
    );
    SwaggerModule.setup('api/docs', app, document);
  }

  const sql = createSql(config.get('DATABASE_URL'), { max: 1 });
  try {
    await migrate(sql, (msg) => logger.log(msg, 'Migrator'));
  } finally {
    await sql.end();
  }

  await app.listen(config.get('PORT'), '0.0.0.0');

  if (config.get('SEED_ON_START'))
    void seedWhenReady(config.get('DATABASE_URL'), (msg) => logger.log(msg, 'Seed'));
}

async function seedWhenReady(databaseUrl: string, log: (msg: string) => void): Promise<void> {
  for (let attempt = 1; attempt <= 90; attempt++) {
    const sql = createSql(databaseUrl, { max: 1 });
    try {
      await seed(sql, undefined, log);
      return;
    } catch (error) {
      log(`attempt ${attempt} failed: ${error instanceof Error ? error.message : String(error)}`);
      await new Promise((resolve) => setTimeout(resolve, 10_000));
    } finally {
      await sql.end();
    }
  }
}

void bootstrap();
