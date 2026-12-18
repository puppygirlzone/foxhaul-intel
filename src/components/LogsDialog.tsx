export function LogsDialog({
  appLog,
  logFolder,
  gameSystem,
  includeRoute,
  includeChat,
  preview,
  reportConfigured,
  sendNote,
  desktop,
  onClose,
  onPickFolder,
  onGuessFolder,
  onFolderText,
  onFolderCommit,
  onIncludeRoute,
  onIncludeChat,
  onCopy,
  onSend,
}: {
  appLog: string[];
  logFolder: string;
  gameSystem: string | null;
  includeRoute: boolean;
  includeChat: boolean;
  preview: string;
  reportConfigured: boolean;
  sendNote: string;
  desktop: boolean;
  onClose: () => void;
  onPickFolder: () => void;
  onGuessFolder: () => void;
  onFolderText: (value: string) => void;
  onFolderCommit: (value: string) => void;
  onIncludeRoute: (value: boolean) => void;
  onIncludeChat: (value: boolean) => void;
  onCopy: () => void;
  onSend: () => void;
}) {
  return (
    <div className="dialog-back" role="presentation" onMouseDown={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-labelledby="logs-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <h2 id="logs-title">Logs</h2>
        <p className="muted">This stays on this machine until you send the report below.</p>
        <pre className="report">{appLog.length > 0 ? appLog.join("\n") : "No app messages yet."}</pre>
        <label>
          EVE logs folder
          <input
            value={logFolder}
            placeholder="Documents/EVE/logs"
            onChange={(event) => onFolderText(event.target.value)}
            onBlur={(event) => onFolderCommit(event.target.value)}
          />
        </label>
        <div className="actions">
          <button type="button" className="secondary" onClick={onPickFolder} disabled={!desktop}>
            Pick folder
          </button>
          <button type="button" className="secondary" onClick={onGuessFolder} disabled={!desktop}>
            Find EVE logs
          </button>
        </div>
        <p className="muted">{gameSystem ? `Game log says you are in ${gameSystem}.` : "No current system read from the game log yet."}</p>
        <label className="check">
          <input type="checkbox" checked={includeRoute} onChange={(event) => onIncludeRoute(event.target.checked)} />
          Include the route name in the report
        </label>
        <label className="check">
          <input type="checkbox" checked={includeChat} onChange={(event) => onIncludeChat(event.target.checked)} />
          Include a game log excerpt in the report
        </label>
        <p className="muted">This is the exact text that would be sent.</p>
        <pre className="report">{preview}</pre>
        <div className="actions">
          <button type="button" className="secondary" onClick={onCopy}>
            Copy
          </button>
          {reportConfigured ? (
            <button type="button" onClick={onSend}>
              Send this report to FoxHaul
            </button>
          ) : (
            <span className="muted">This build has no report destination. Copy the text instead.</span>
          )}
        </div>
        {sendNote ? <p className="muted">{sendNote}</p> : null}
        <div className="actions">
          <button type="button" className="secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
