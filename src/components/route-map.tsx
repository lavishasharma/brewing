"use client";

import type { Map as MapLibre, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { Category } from "@/lib/categories";
import type { LatLng } from "@/lib/geo";
import { CATEGORY_COLOR } from "./category-mark";

export type MapPoint = LatLng & {
  label: string;
  category: Category;
  kind: "place" | "kiosk";
  /** Shown inside the marker, usually the stop number. */
  text?: string;
  href?: string;
};

/** Loads the map library only when a map is on the page. */
export async function loadMapLibre() {
  const maplibre = await import("maplibre-gl");
  maplibre.setWorkerUrl("/maplibre/maplibre-gl-worker.mjs");
  return maplibre;
}

export const mapStyle = (dark: boolean) =>
  `https://tiles.openfreemap.org/styles/${dark ? "dark" : "positron"}`;

/** The map draws on a canvas, which cannot read the variables in globals.css. */
export const MAP_LINE = { lead: "#1b3833", gilt: "#e6ae35" };

/** Points on a map, joined by the gilt line when `route` is set. */
export function RouteMap({
  points,
  route = false,
  title,
  className = "h-80",
}: {
  points: MapPoint[];
  route?: boolean;
  title: string;
  className?: string;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  // Effects compare by identity, and the server sends new arrays on every refresh.
  const data = JSON.stringify(points);

  useEffect(() => {
    const stops = JSON.parse(data) as MapPoint[];
    if (stops.length === 0 || !container.current) return;
    const scheme = matchMedia("(prefers-color-scheme: dark)");
    let map: MapLibre | undefined;
    let cancelled = false;
    const markers: Marker[] = [];

    const setUp = async () => {
      const { LngLatBounds, Map, Marker, NavigationControl } = await loadMapLibre();
      if (cancelled || !container.current) return;
      const bounds = new LngLatBounds();
      for (const p of stops) bounds.extend([p.lng, p.lat]);

      map = new Map({
        container: container.current,
        style: mapStyle(scheme.matches),
        bounds,
        fitBoundsOptions: { padding: 48, maxZoom: 16 },
        cooperativeGestures: true,
        attributionControl: { compact: true },
      });
      map.addControl(new NavigationControl({ showCompass: false }), "top-right");

      if (route) {
        // Runs again after a light/dark switch, which replaces every layer.
        map.on("style.load", () => {
          map?.addSource("route", {
            type: "geojson",
            data: {
              type: "Feature",
              properties: {},
              geometry: { type: "LineString", coordinates: stops.map((p) => [p.lng, p.lat]) },
            },
          });
          const layout = { "line-join": "round", "line-cap": "round" } as const;
          map?.addLayer({ id: "route-edge", type: "line", source: "route", layout, paint: { "line-color": MAP_LINE.lead, "line-width": 8 } });
          map?.addLayer({ id: "route", type: "line", source: "route", layout, paint: { "line-color": MAP_LINE.gilt, "line-width": 5 } });
        });
      }

      for (const [i, p] of stops.entries()) {
        const element = document.createElement(p.href ? "a" : "span");
        if (p.href) element.setAttribute("href", p.href);
        element.textContent = p.text ?? "";
        element.title = p.label;
        element.setAttribute("aria-label", p.label);
        element.className =
          "flex items-center justify-center border-2 border-lead text-xs font-bold tabular-nums";
        if (route) {
          element.classList.add("light-stop");
          element.dataset.light = "";
        }
        element.style.cssText = `--step:${i};width:${p.text ? 28 : 18}px;height:${p.text ? 28 : 18}px;border-radius:${
          p.kind === "place" ? "50%" : "22%"
        };background:${CATEGORY_COLOR[p.category]};color:var(--on-category)`;
        markers.push(new Marker({ element }).setLngLat([p.lng, p.lat]).addTo(map));
      }
    };
    setUp().catch((error: unknown) => {
      console.error(error);
      if (!cancelled) setFailed(true);
    });

    const restyle = () => map?.setStyle(mapStyle(scheme.matches));
    scheme.addEventListener("change", restyle);
    return () => {
      cancelled = true;
      scheme.removeEventListener("change", restyle);
      for (const marker of markers) marker.remove();
      map?.remove();
    };
  }, [data, route]);

  if (points.length === 0) return null;
  return (
    <section
      aria-label={title}
      className={`relative overflow-hidden rounded-xl border-[1.5px] border-lead bg-card dark:border-rule ${className}`}
    >
      {failed ? (
        <p className="flex h-full items-center justify-center p-6 text-center text-soft">
          The map could not load. Everything on it is also listed on this page.
        </p>
      ) : (
        <div ref={container} className="h-full" />
      )}
    </section>
  );
}
