import { Global, Module } from '@nestjs/common';
import { AppConfig } from '../../config/app-config.service';
import { KeycloakAdminClient } from './keycloak-admin.client';

export const IDENTITY_ADMIN = Symbol('IDENTITY_ADMIN');

export type IdentityAdmin = Pick<
  KeycloakAdminClient,
  'findByEmail' | 'createUser' | 'updateUser' | 'resetPassword' | 'logoutUser' | 'deleteUser'
>;

@Global()
@Module({
  providers: [
    {
      provide: IDENTITY_ADMIN,
      inject: [AppConfig],
      useFactory: (config: AppConfig): IdentityAdmin =>
        new KeycloakAdminClient({
          baseUrl: config.get('KEYCLOAK_INTERNAL_URL'),
          realm: config.get('KEYCLOAK_REALM'),
          clientId: config.get('KEYCLOAK_ADMIN_CLIENT_ID'),
          clientSecret: config.get('KEYCLOAK_ADMIN_CLIENT_SECRET'),
        }),
    },
  ],
  exports: [IDENTITY_ADMIN],
})
export class IdentityModule {}
