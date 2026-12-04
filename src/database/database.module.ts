import { Global, Inject, Module, OnApplicationShutdown } from '@nestjs/common';
import { AppConfig } from '../config/app-config.service';
import { createSql, type Sql } from './create-sql';
import { SQL } from './database.constants';

@Global()
@Module({
  providers: [
    {
      provide: SQL,
      inject: [AppConfig],
      useFactory: (config: AppConfig): Sql => createSql(config.get('DATABASE_URL')),
    },
  ],
  exports: [SQL],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(SQL) private readonly sql: Sql) {}

  async onApplicationShutdown(): Promise<void> {
    await this.sql.end({ timeout: 5 });
  }
}
