"use client";
import * as React from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

/** [minX, minY, maxX, maxY] in scene coordinates. */
type Bounds = [number, number, number, number];
type Axis = "x" | "y";
type Geometry = { view: Bounds; extent: Bounds };

type SceneEl = {
  x: number;
  y: number;
  width: number;
  height: number;
  angle?: number;
  isDeleted?: boolean;
  points?: readonly (readonly [number, number])[];
};

const MIN_THUMB = 28;
/** Gap kept free at the end of each track so the two bars never overlap. */
const CORNER = 14;

/** Axis-aligned bounds of everything on the canvas (rotation-aware), or null for an empty canvas. */
export function sceneBounds(elements: readonly unknown[]): Bounds | null {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const raw of elements) {
    const e = raw as SceneEl;
    if (e.isDeleted) continue;
    let x0: number, y0: number, x1: number, y1: number;
    if (e.points?.length) {
      x0 = y0 = Infinity;
      x1 = y1 = -Infinity;
      for (const [px, py] of e.points) {
        x0 = Math.min(x0, e.x + px);
        y0 = Math.min(y0, e.y + py);
        x1 = Math.max(x1, e.x + px);
        y1 = Math.max(y1, e.y + py);
      }
    } else {
      x0 = e.x;
      y0 = e.y;
      x1 = e.x + e.width;
      y1 = e.y + e.height;
    }
    if (e.angle) {
      // Bounding box of the rotated rectangle around its centre.
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const w = x1 - x0, h = y1 - y0;
      const c = Math.abs(Math.cos(e.angle)), s = Math.abs(Math.sin(e.angle));
      const hw = (w * c + h * s) / 2, hh = (w * s + h * c) / 2;
      x0 = cx - hw;
      x1 = cx + hw;
      y0 = cy - hh;
      y1 = cy + hh;
    }
    minX = Math.min(minX, x0);
    minY = Math.min(minY, y0);
    maxX = Math.max(maxX, x1);
    maxY = Math.max(maxY, y1);
  }
  return Number.isFinite(minX) ? [minX, minY, maxX, maxY] : null;
}

/**
 * Scrollable extent: everything on the canvas, with half a screen of room around it so any
 * part of the drawing can be scrolled to the middle of the screen, plus whatever is on screen.
 */
export function scrollExtent(view: Bounds, content: Bounds): Bounds {
  const padX = (view[2] - view[0]) / 2, padY = (view[3] - view[1]) / 2;
  return [
    Math.min(view[0], content[0] - padX),
    Math.min(view[1], content[1] - padY),
    Math.max(view[2], content[2] + padX),
    Math.max(view[3], content[3] + padY),
  ];
}

/** Thumb position and size in px for one axis; null when there's nothing to scroll. */
export function thumbFor(geo: Geometry, axis: Axis, trackLen: number) {
  const i = axis === "x" ? 0 : 1;
  const extLen = geo.extent[i + 2] - geo.extent[i];
  const viewLen = geo.view[i + 2] - geo.view[i];
  if (trackLen <= 0 || extLen - viewLen < 1) return null;
  const size = Math.min(trackLen, Math.max(MIN_THUMB, (viewLen / extLen) * trackLen));
  const offset = ((geo.view[i] - geo.extent[i]) / (extLen - viewLen)) * (trackLen - size);
  return { size, offset: Math.max(0, Math.min(trackLen - size, offset)), scenePerPx: (extLen - viewLen) / Math.max(1, trackLen - size) };
}

/**
 * Draggable horizontal and vertical scrollbars for the infinite canvas. Drag a thumb to scroll,
 * or click the track to page by most of a screen.
 */
export function CanvasScrollbars({ api }: { api: ExcalidrawImperativeAPI | null }) {
  const [geo, setGeo] = React.useState<Geometry | null>(null);
  const [tracks, setTracks] = React.useState({ x: 0, y: 0 });
  const hTrack = React.useRef<HTMLDivElement>(null);
  const vTrack = React.useRef<HTMLDivElement>(null);
  const frozen = React.useRef<Bounds | null>(null); // extent held still while a thumb is dragged
  const [dragging, setDragging] = React.useState<Axis | null>(null);

  const measure = React.useCallback(() => {
    if (!api) return;
    const s = api.getAppState();
    const z = s.zoom.value;
    const view: Bounds = [-s.scrollX, -s.scrollY, -s.scrollX + s.width / z, -s.scrollY + s.height / z];
    const content = sceneBounds(api.getSceneElements());
    if (!content) return setGeo(null);
    setGeo({ view, extent: frozen.current ?? scrollExtent(view, content) });
  }, [api]);

  React.useEffect(() => {
    if (!api) return;
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    schedule();
    const offChange = api.onChange(schedule);
    const offScroll = api.onScrollChange(schedule);
    window.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      offChange();
      offScroll();
      window.removeEventListener("resize", schedule);
    };
  }, [api, measure]);

  React.useEffect(() => {
    const ro = new ResizeObserver(() => setTracks({ x: hTrack.current?.clientWidth ?? 0, y: vTrack.current?.clientHeight ?? 0 }));
    if (hTrack.current) ro.observe(hTrack.current);
    if (vTrack.current) ro.observe(vTrack.current);
    return () => ro.disconnect();
  }, []);

  const scrollBy = (axis: Axis, sceneDelta: number) => {
    if (!api) return;
    const s = api.getAppState();
    api.updateScene({ appState: { scrollX: s.scrollX - (axis === "x" ? sceneDelta : 0), scrollY: s.scrollY - (axis === "y" ? sceneDelta : 0) } });
  };

  const onThumbDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const axis = e.currentTarget.dataset.axis as Axis;
    if (!api || !geo || e.button !== 0) return;
    const thumb = thumbFor(geo, axis, tracks[axis]);
    if (!thumb) return;
    e.preventDefault();
    e.stopPropagation();
    const el = e.currentTarget;
    el.setPointerCapture(e.pointerId);
    frozen.current = geo.extent;
    setDragging(axis);
    const s = api.getAppState();
    const p0 = axis === "x" ? e.clientX : e.clientY;
    const move = (ev: PointerEvent) => {
      const d = ((axis === "x" ? ev.clientX : ev.clientY) - p0) * thumb.scenePerPx;
      api.updateScene({ appState: { scrollX: s.scrollX - (axis === "x" ? d : 0), scrollY: s.scrollY - (axis === "y" ? d : 0) } });
    };
    const end = () => {
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", end);
      el.removeEventListener("pointercancel", end);
      frozen.current = null;
      setDragging(null);
      requestAnimationFrame(measure);
    };
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", end);
    el.addEventListener("pointercancel", end);
  };

  const onTrackDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const axis = e.currentTarget.dataset.axis as Axis;
    if (!geo || e.button !== 0 || e.target !== e.currentTarget) return;
    const thumb = thumbFor(geo, axis, tracks[axis]);
    if (!thumb) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const at = axis === "x" ? e.clientX - rect.left : e.clientY - rect.top;
    const i = axis === "x" ? 0 : 1;
    const page = (geo.view[i + 2] - geo.view[i]) * 0.85;
    scrollBy(axis, at < thumb.offset ? -page : page);
  };

  const h = geo ? thumbFor(geo, "x", tracks.x) : null;
  const v = geo ? thumbFor(geo, "y", tracks.y) : null;

  const track = "group/track pointer-events-auto absolute z-[3] flex touch-none select-none";
  const thumbCls = (axis: Axis) =>
    cnThumb(dragging === axis);

  return (
    <>
      <div
        ref={hTrack}
        className={`${track} bottom-0.5 left-2 h-3 items-center pointer-coarse:h-5`}
        style={{ right: CORNER + 4, visibility: h ? "visible" : "hidden" }}
        onPointerDown={onTrackDown}
        onMouseDown={keepFocus}
        data-axis="x"
        data-testid="scrollbar-x"
        aria-hidden
      >
        {h ? (
          <div className={`${thumbCls("x")} h-1.5 group-hover/track:h-2 pointer-coarse:h-2.5`} style={{ width: h.size, transform: `translateX(${h.offset}px)` }} onPointerDown={onThumbDown} data-axis="x" data-testid="scrollbar-x-thumb" />
        ) : null}
      </div>
      <div
        ref={vTrack}
        className={`${track} right-0.5 top-2 w-3 flex-col items-center pointer-coarse:w-5`}
        style={{ bottom: CORNER + 4, visibility: v ? "visible" : "hidden" }}
        onPointerDown={onTrackDown}
        onMouseDown={keepFocus}
        data-axis="y"
        data-testid="scrollbar-y"
        aria-hidden
      >
        {v ? (
          <div className={`${thumbCls("y")} w-1.5 group-hover/track:w-2 pointer-coarse:w-2.5`} style={{ height: v.size, transform: `translateY(${v.offset}px)` }} onPointerDown={onThumbDown} data-axis="y" data-testid="scrollbar-y-thumb" />
        ) : null}
      </div>
    </>
  );
}

/** Clicking a scrollbar shouldn't move keyboard focus off the canvas (it would break shortcuts). */
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

function cnThumb(active: boolean) {
  return `shrink-0 self-start rounded-full transition-[width,height,background-color] duration-100 ${
    active ? "bg-foreground/55" : "bg-foreground/25 hover:bg-foreground/45"
  }`;
}
