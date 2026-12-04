import { Global, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { TokenCipher } from '../../common/crypto/token-cipher';
import { AppConfig } from '../../config/app-config.service';
import { AuthController } from './auth.controller';
import { AuthGuard } from './auth.guard';
import { OIDC_CLIENT } from './oidc.client';
import { OpenIdClient } from './openid.client';
import { SessionsService, TOKEN_CIPHER } from './sessions.service';

@Global()
@Module({
  controllers: [AuthController],
  providers: [
    {
      provide: OIDC_CLIENT,
      inject: [AppConfig],
      useFactory: (config: AppConfig) => new OpenIdClient(config),
    },
    {
      provide: TOKEN_CIPHER,
      inject: [AppConfig],
      useFactory: (config: AppConfig) => new TokenCipher(config.get('SESSION_ENC_KEY')),
    },
    SessionsService,
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
  exports: [SessionsService],
})
export class AuthModule implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;

  constructor(private readonly sessions: SessionsService) {}

  onModuleInit(): void {
    this.timer = setInterval(
      () => void this.sessions.purgeExpired().catch(() => undefined),
      10 * 60_000,
    );
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }
}
