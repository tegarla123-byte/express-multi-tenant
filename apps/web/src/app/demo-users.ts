export interface DemoIdentity {
  id: string;
  label: string;
  description: string;
}

/**
 * Local development identities matching apps/api/src/tenancy/tenant-store.ts.
 * Replaced by OIDC/Cognito PKCE session state in Roadmap Module 03/05.
 */
export const DEMO_USERS: readonly DemoIdentity[] = [
  { id: 'user-alice', label: 'Alice (alice@acme.test)', description: 'OWNER in Acme, MEMBER in Globex' },
  { id: 'user-bob', label: 'Bob (bob@acme.test)', description: 'MEMBER in Acme' },
  { id: 'user-auditor', label: 'Alex (auditor@acme.test)', description: 'AUDITOR in Acme (read + audit)' },
  { id: 'user-charlie', label: 'Charlie (charlie@globex.test)', description: 'ADMIN in Globex' },
];
