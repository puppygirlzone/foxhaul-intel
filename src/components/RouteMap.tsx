import { useEffect, useRef, useState } from "react";
import type { SystemThreat } from "../core/kills.ts";
import type { RouteSystem } from "../core/route.ts";
import { securityColor } from "../core/security.ts";
import type { SystemRec } from "../core/universe.ts";

type View = { cx: number; cy: number; scale: number };

function boundsOf(systems: Array<{ x: number; z: number }>) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const system of systems) {
    minX = Math.min(minX, system.x);
    maxX = Math.max(maxX, system.x);
    minZ = Math.min(minZ, system.z);
    maxZ = Math.max(maxZ, system.z);
  }
  if (!Number.isFinite(minX)) return { minX: 0, maxX: 1, minZ: 0, maxZ: 1 };
  return { minX, maxX, minZ, maxZ };
}

function fit(systems: Array<{ x: number; z: number }>, width: number, height: number): View {
  const bounds = boundsOf(systems);
  const worldW = Math.max(bounds.maxX - bounds.minX, 1);
  const worldH = Math.max(bounds.maxZ - bounds.minZ, 1);
  const fitted = 0.96 * Math.min(width / worldW, height / worldH);
  return {
    cx: (bounds.minX + bounds.maxX) / 2,
    cy: (bounds.minZ + bounds.maxZ) / 2,
    scale: Number.isFinite(fitted) && fitted > 0 ? fitted : 1e-15,
  };
}

export function RouteMap({
  systems,
  path,
  threats,
  selectedId,
  onSelect,
}: {
  systems: SystemRec[];
  path: RouteSystem[];
  threats: Map<number, SystemThreat>;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const view = useRef<View>({ cx: 0, cy: 0, scale: 1 });
  const fittedCount = useRef(0);
  const points = useRef<Array<{ id: number; sx: number; sy: number }>>([]);
  const [hover, setHover] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const redraw = () => setTick((value) => value + 1);

  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(() => redraw());
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const node = frame.current;
    const surface = canvas.current;
    if (!node || !surface || systems.length === 0) return;
    const width = node.clientWidth;
    const height = node.clientHeight;
    if (width < 2 || height < 2) return;
    if (fittedCount.current !== systems.length) {
      view.current = fit(systems, width, height);
      fittedCount.current = systems.length;
    }
    const ratio = window.devicePixelRatio || 1;
    surface.width = Math.round(width * ratio);
    surface.height = Math.round(height * ratio);
    const ctx = surface.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#120e0c";
    ctx.fillRect(0, 0, width, height);
    const glow = ctx.createRadialGradient(width * 0.15, height * 0.08, 0, width * 0.2, 0, width * 0.7);
    glow.addColorStop(0, "rgba(230, 115, 15, 0.18)");
    glow.addColorStop(1, "rgba(230, 115, 15, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    const current = view.current;
    const toScreen = (x: number, z: number) => ({
      sx: width / 2 + (x - current.cx) * current.scale,
      sy: height / 2 - (z - current.cy) * current.scale,
    });
    const byId = new Map(systems.map((system) => [system.id, system]));
    const routeIds = new Set(path.map((system) => system.id));
    const buckets = new Map<string, Array<{ sx: number; sy: number; id: number }>>();
    const projected: Array<{ id: number; sx: number; sy: number }> = [];

    for (const system of systems) {
      const point = toScreen(system.x, system.z);
      if (point.sx < -20 || point.sy < -20 || point.sx > width + 20 || point.sy > height + 20) continue;
      projected.push({ id: system.id, sx: point.sx, sy: point.sy });
      const color = securityColor(system.security);
      const list = buckets.get(color) ?? [];
      list.push({ ...point, id: system.id });
      buckets.set(color, list);
    }
    points.current = projected;

    for (const [color, list] of buckets) {
      ctx.beginPath();
      for (const point of list) {
        const radius = routeIds.has(point.id) ? 3.4 : 1.5;
        ctx.moveTo(point.sx + radius, point.sy);
        ctx.arc(point.sx, point.sy, radius, 0, Math.PI * 2);
      }
      ctx.fillStyle = color;
      ctx.fill();
    }

    if (path.length > 1) {
      ctx.beginPath();
      path.forEach((system, index) => {
        const full = byId.get(system.id);
        if (!full) return;
        const point = toScreen(full.x, full.z);
        if (index === 0) ctx.moveTo(point.sx, point.sy);
        else ctx.lineTo(point.sx, point.sy);
      });
      ctx.strokeStyle = "rgba(255, 251, 255, 0.88)";
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    ctx.font = "12px Geist Sans, Segoe UI, sans-serif";
    ctx.textBaseline = "middle";
    let lastLabel = { sx: -999, sy: -999 };
    for (const system of path) {
      const full = byId.get(system.id);
      if (!full) continue;
      const point = toScreen(full.x, full.z);
      const threat = threats.get(system.id);
      const danger = threat?.level === "danger";
      const caution = threat?.level === "caution";
      if (danger || caution) {
        ctx.beginPath();
        ctx.arc(point.sx, point.sy, 7, 0, Math.PI * 2);
        ctx.strokeStyle = danger ? "#e23b3b" : "#e6c35c";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      if (system.id === selectedId || system.id === hover) {
        ctx.beginPath();
        ctx.arc(point.sx, point.sy, 9, 0, Math.PI * 2);
        ctx.strokeStyle = "#fffbff";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      const close = Math.hypot(point.sx - lastLabel.sx, point.sy - lastLabel.sy) < 36;
      if (close && system.id !== selectedId && !danger) continue;
      const text = system.name;
      const pad = 4;
      const box = ctx.measureText(text);
      const boxW = box.width + pad * 2;
      const boxH = 16;
      ctx.fillStyle = "rgba(18, 14, 12, 0.88)";
      ctx.fillRect(point.sx + 8, point.sy - boxH / 2, boxW, boxH);
      ctx.fillStyle = "#fffbff";
      ctx.fillText(text, point.sx + 8 + pad, point.sy);
      lastLabel = point;
    }
  }, [systems, path, threats, selectedId, hover, tick]);

  useEffect(() => {
    const node = canvas.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = node.getBoundingClientRect();
      const sx = event.clientX - rect.left;
      const sy = event.clientY - rect.top;
      const factor = event.deltaY < 0 ? 1.12 : 0.89;
      const current = view.current;
      const worldX = current.cx + (sx - rect.width / 2) / current.scale;
      const worldZ = current.cy - (sy - rect.height / 2) / current.scale;
      const scale = Math.min(Math.max(current.scale * factor, 1e-16), 1e-6);
      current.scale = scale;
      current.cx = worldX - (sx - rect.width / 2) / scale;
      current.cy = worldZ + (sy - rect.height / 2) / scale;
      redraw();
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  function nearest(event: React.PointerEvent<HTMLCanvasElement>): number | null {
    const rect = event.currentTarget.getBoundingClientRect();
    const sx = event.clientX - rect.left;
    const sy = event.clientY - rect.top;
    let best: number | null = null;
    let bestDistance = 14;
    for (const point of points.current) {
      const distance = Math.hypot(point.sx - sx, point.sy - sy);
      if (distance < bestDistance) {
        best = point.id;
        bestDistance = distance;
      }
    }
    return best;
  }

  function fitTarget(target: Array<{ x: number; z: number }>) {
    const node = frame.current;
    if (!node || target.length === 0) return;
    view.current = fit(target, node.clientWidth, node.clientHeight);
    redraw();
  }

  const routeSystems = path
    .map((system) => systems.find((entry) => entry.id === system.id))
    .filter((system): system is SystemRec => Boolean(system));

  return (
    <section className="card map-card">
      <div className="map-head">
        <h2>Map</h2>
        <div className="actions">
          <button type="button" className="secondary" onClick={() => fitTarget(routeSystems.length > 0 ? routeSystems : systems)}>
            {routeSystems.length > 0 ? "Fit route" : "Fit map"}
          </button>
        </div>
      </div>
      <div className="map-frame" ref={frame}>
        <canvas
          ref={canvas}
          aria-label="New Eden map"
          onPointerDown={(event) => {
            const id = nearest(event);
            if (id) onSelect(id);
            const startX = event.clientX;
            const startY = event.clientY;
            const origin = { ...view.current };
            const move = (ev: PointerEvent) => {
              view.current.cx = origin.cx - (ev.clientX - startX) / origin.scale;
              view.current.cy = origin.cy + (ev.clientY - startY) / origin.scale;
              redraw();
            };
            const up = () => {
              window.removeEventListener("pointermove", move);
              window.removeEventListener("pointerup", up);
            };
            window.addEventListener("pointermove", move);
            window.addEventListener("pointerup", up);
          }}
          onPointerMove={(event) => setHover(nearest(event))}
        />
        {systems.length === 0 ? <p className="map-note">Loading the star map…</p> : null}
      </div>
    </section>
  );
}
