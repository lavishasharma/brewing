"use client";

import { LocateFixed } from "lucide-react";
import type { Map as MapLibre, Marker } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import type { LatLng } from "@/lib/geo";
import { loadMapLibre, MAP_LINE, mapStyle } from "./route-map";

const round = (n: number) => Math.round(n * 1e6) / 1e6;

/** Picks a point by dragging a pin, tapping the map, using GPS or typing it in. */
export function PinPicker({ start }: { start: LatLng }) {
  const [pin, setPin] = useState(start);
  const [note, setNote] = useState<string>();
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre>(null);
  const marker = useRef<Marker>(null);
  const first = useRef(start);

  useEffect(() => {
    let cancelled = false;
    const setUp = async () => {
      const maplibre = await loadMapLibre();
      if (cancelled || !container.current) return;
      const { lat, lng } = first.current;
      map.current = new maplibre.Map({
        container: container.current,
        style: mapStyle(matchMedia("(prefers-color-scheme: dark)").matches),
        center: [lng, lat],
        zoom: 15,
        attributionControl: { compact: true },
      });
      map.current.addControl(new maplibre.NavigationControl({ showCompass: false }), "top-right");
      marker.current = new maplibre.Marker({ draggable: true, color: MAP_LINE.gilt })
        .setLngLat([lng, lat])
        .addTo(map.current);
      const take = (at: LatLng) => setPin({ lat: round(at.lat), lng: round(at.lng) });
      marker.current.on("dragend", () => take(marker.current!.getLngLat()));
      map.current.on("click", (event) => take(event.lngLat));
    };
    setUp().catch(() => setNote("The map could not load. You can type the position instead."));
    return () => {
      cancelled = true;
      map.current?.remove();
    };
  }, []);

  useEffect(() => {
    marker.current?.setLngLat([pin.lng, pin.lat]);
  }, [pin]);

  const locate = () => {
    setNote("Finding you…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const here = { lat: round(coords.latitude), lng: round(coords.longitude) };
        setPin(here);
        map.current?.jumpTo({ center: [here.lng, here.lat], zoom: 17 });
        setNote(undefined);
      },
      () => setNote("Your browser did not share a location. Drag the pin instead."),
      { enableHighAccuracy: true, timeout: 10_000 },
    );
  };

  const typed = (key: "lat" | "lng") => (event: React.ChangeEvent<HTMLInputElement>) => {
    const value = event.target.valueAsNumber;
    if (Number.isFinite(value)) setPin((p) => ({ ...p, [key]: value }));
  };

  return (
    <fieldset>
      <legend className="mb-1 text-sm font-semibold">Where is it?</legend>
      <div ref={container} className="h-72 overflow-hidden rounded-xl border-[1.5px] border-lead bg-card dark:border-rule" />
      <div className="mt-2 flex flex-wrap items-end gap-3">
        <button type="button" onClick={locate} className="btn btn-line">
          <LocateFixed aria-hidden size={18} />
          Use my location
        </button>
        <label className="grid text-sm">
          Latitude
          <input className="input mt-1 w-36 tabular-nums" type="number" step="any" name="lat" value={pin.lat} onChange={typed("lat")} required />
        </label>
        <label className="grid text-sm">
          Longitude
          <input className="input mt-1 w-36 tabular-nums" type="number" step="any" name="lng" value={pin.lng} onChange={typed("lng")} required />
        </label>
      </div>
      <p role="status" className="mt-1 text-sm text-soft">
        {note ?? "Drag the pin or tap the map."}
      </p>
    </fieldset>
  );
}
