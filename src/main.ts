import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { createValidationPipe } from './common/pipes/validation.pipe';
import { AppConfig } from './config/app-config.service';
import { createSql } from './database/create-sql';
import { migrate } from './database/migrator';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const config = app.get(AppConfig);
  const logger = app.get(Logger);
  app.useLogger(logger);

  app.set('trust proxy', 1);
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
}

void bootstrap();
