import type { SessionContext } from '../modules/auth/sessions.service';
import type { RoleCode } from '../shared';

declare global {
  namespace Express {
    interface AuthenticatedUser {
      id: string;
      keycloakId: string;
      email: string;
      firstName: string;
      lastName: string;
      roles: RoleCode[];
    }

    interface Request {
      user?: AuthenticatedUser;
      session?: SessionContext;
    }
  }
}

export {};
