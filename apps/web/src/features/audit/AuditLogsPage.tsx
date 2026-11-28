import { Can } from '../../components/Can';
import { ProblemBanner } from '../../components/ProblemBanner';
import { useAuditLogs } from './audit.api';

export function AuditLogsPage() {
  return (
    <Can
      permission="audit:read"
      fallback={
        <section className="card">
          <div className="empty-state">
            You do not have the <code>audit:read</code> permission in this organization. Switch to
            an <strong>OWNER</strong>, <strong>ADMIN</strong>, or <strong>AUDITOR</strong> identity
            to view append-only audit logs.
          </div>
        </section>
      }
    >
      <AuditLogsTable />
    </Can>
  );
}

function AuditLogsTable() {
  const auditQuery = useAuditLogs(50);
  const logs = auditQuery.data ?? [];

  return (
    <section className="card" aria-label="Audit Logs">
      <div className="card-header">
        <h2>Append-Only Audit Logs ({logs.length})</h2>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={auditQuery.isFetching}
          onClick={() => void auditQuery.refetch()}
        >
          {auditQuery.isFetching ? 'Refreshing...' : 'Refresh'}
        </button>
      </div>

      <ProblemBanner error={auditQuery.error} />

      {auditQuery.isLoading ? (
        <div className="empty-state">Loading audit logs...</div>
      ) : logs.length === 0 ? (
        <div className="empty-state">
          No audit events recorded yet for this organization. Create, update, or delete a task to
          generate events.
        </div>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table className="audit-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Resource</th>
                <th>Before</th>
                <th>After</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((entry) => (
                <tr key={entry.id}>
                  <td>{new Date(entry.createdAt).toLocaleString()}</td>
                  <td>
                    <div>{entry.actorEmail}</div>
                    <small>{entry.actorId}</small>
                  </td>
                  <td>
                    <span className="badge">{entry.action}</span>
                  </td>
                  <td>
                    <code>
                      {entry.resourceType}:{entry.resourceId.slice(0, 8)}
                    </code>
                  </td>
                  <td>
                    <pre className="json-preview">
                      {entry.beforeState ? JSON.stringify(entry.beforeState, null, 2) : 'null'}
                    </pre>
                  </td>
                  <td>
                    <pre className="json-preview">
                      {entry.afterState ? JSON.stringify(entry.afterState, null, 2) : 'null'}
                    </pre>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
