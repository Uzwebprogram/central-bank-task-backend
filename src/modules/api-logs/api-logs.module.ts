import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { ApiLogsController } from './api-logs.controller';
import { ApiLogsMiddleware } from './api-logs.middleware';
import { ApiLogsService } from './api-logs.service';

@Module({
  controllers: [ApiLogsController],
  providers: [ApiLogsService],
})
export class ApiLogsModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(ApiLogsMiddleware).forRoutes('{*path}');
  }
}
