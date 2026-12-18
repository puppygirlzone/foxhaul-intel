export function Header({
  onLogs,
  session,
  onSession,
  sessionLabel,
}: {
  onLogs: () => void;
  session: string | null;
  onSession: (() => void) | null;
  sessionLabel: string;
}) {
  return (
    <header className="site-header">
      <div className="brand">
        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 7.5 12 3l9 4.5-9 4.5L3 7.5Z" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <path d="M3 7.5V16.5L12 21l9-4.5V7.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <path d="M12 12v9" stroke="currentColor" strokeWidth="1.7" />
        </svg>
        <span className="brand-copy">
          <strong>FoxHaul Intel</strong>
          <span>Haul route check</span>
        </span>
      </div>
      <div className="header-tools">
        {session ? <span className="header-muted">{session}</span> : null}
        {onSession ? (
          <button type="button" className="header-button" onClick={onSession}>
            {sessionLabel}
          </button>
        ) : null}
        <button type="button" className="header-button" onClick={onLogs}>
          Logs
        </button>
      </div>
    </header>
  );
}
