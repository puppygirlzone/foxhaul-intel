import type { DockReport } from "../core/docks.ts";

export function DockCard({ title, report }: { title: string; report: DockReport }) {
  return (
    <section className="card">
      <p className="kicker">{title}</p>
      <h2>{report.place}</h2>
      <p className={report.canDock ? "ok dock-headline" : "bad dock-headline"}>{report.headline}</p>
      <p className="muted">{report.sizeReason}</p>
      <p className="muted">{report.accessReason}</p>
    </section>
  );
}
