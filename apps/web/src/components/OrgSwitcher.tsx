import { DEMO_USERS } from '../app/demo-users';
import { useTenant } from '../app/tenant-provider';

export function OrgSwitcher() {
  const {
    appId,
    userId,
    activeOrgId,
    organizations,
    role,
    switchOrganization,
    switchUser,
  } = useTenant();

  return (
    <div className="switcher-bar" aria-label="Identity and Tenant Switcher">
      <label className="switcher-field">
        <span>Demo User</span>
        <select
          aria-label="Demo User"
          value={userId}
          onChange={(event) => switchUser(event.target.value)}
        >
          {DEMO_USERS.map((user) => (
            <option key={user.id} value={user.id}>
              {user.label} — {user.description}
            </option>
          ))}
        </select>
      </label>

      <label className="switcher-field">
        <span>Organization</span>
        <select
          aria-label="Organization"
          value={activeOrgId ?? ''}
          onChange={(event) => switchOrganization(event.target.value)}
          disabled={organizations.length === 0}
        >
          {organizations.map((org) => (
            <option key={org.organizationId} value={org.organizationId}>
              {org.organizationName} ({org.role})
            </option>
          ))}
        </select>
      </label>

      <span className="badge badge-muted" title="Registered IAM Application ID">
        App: {appId}
      </span>

      {role ? (
        <span className="badge badge-role" title="Active role in current organization">
          Role: {role}
        </span>
      ) : null}
    </div>
  );
}
