import { isApiError } from '../lib/problem-details';

export interface ProblemBannerProps {
  error: unknown;
  onDismiss?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}

/**
 * Displays backend RFC 7807 Problem Details uniformly across all features.
 */
export function ProblemBanner({
  error,
  onDismiss,
  actionLabel,
  onAction,
}: ProblemBannerProps) {
  if (!error) {
    return null;
  }

  if (isApiError(error)) {
    const { problem } = error;
    return (
      <div className="problem-banner" role="alert">
        <div className="problem-banner-header">
          <strong>
            {problem.title} ({problem.status})
          </strong>
          <span className="problem-meta">
            Code: <code>{problem.code}</code> · Request ID: <code>{problem.requestId}</code>
          </span>
        </div>
        <p className="problem-detail">{problem.detail}</p>
        {problem.errors && problem.errors.length > 0 ? (
          <ul className="problem-field-list">
            {problem.errors.map((item, idx) => (
              <li key={`${item.field}-${idx}`}>
                <code>{item.field}</code>: {item.message}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="problem-actions">
          {actionLabel && onAction ? (
            <button type="button" className="btn btn-secondary" onClick={onAction}>
              {actionLabel}
            </button>
          ) : null}
          {onDismiss ? (
            <button type="button" className="btn btn-ghost" onClick={onDismiss}>
              Dismiss
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  const message = error instanceof Error ? error.message : 'An unexpected error occurred.';
  return (
    <div className="problem-banner" role="alert">
      <strong>Error</strong>
      <p className="problem-detail">{message}</p>
    </div>
  );
}
