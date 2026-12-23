"use client";

import { ScanText } from "lucide-react";
import { useRef, useState } from "react";
import type { MenuItem } from "@/lib/menu";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { rupees } from "@/lib/spot-text";
import { Spinner } from "./form";

/**
 * Reads a photo of a menu or bill, then fills "What you had" and "Spent" in the
 * surrounding form as dishes are ticked. Nothing is saved until the form is.
 */
export function MenuReader() {
  const box = useRef<HTMLDivElement>(null);
  /** What was typed before the photo. Ticking dishes adds to it. */
  const typed = useRef<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [items, setItems] = useState<MenuItem[]>([]);
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());

  const field = (name: string) =>
    box.current?.closest("form")?.elements.namedItem(name) as HTMLInputElement;

  const read = async (file: File) => {
    setBusy(true);
    setError(undefined);
    try {
      const response = await fetch("/api/menu", { method: "POST", body: await shrinkPhoto(file) });
      const body = (await response.json().catch(() => null)) as {
        items?: MenuItem[];
        error?: string;
      } | null;
      if (!response.ok || !body?.items) {
        throw new Error(body?.error ?? "That photo could not be read. Try again.");
      }
      typed.current = field("items").value.split(",").map((s) => s.trim()).filter(Boolean);
      setItems(body.items);
      setTicked(new Set());
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
  };

  const toggle = (name: string) => {
    const next = new Set(ticked);
    if (!next.delete(name)) next.add(name);
    setTicked(next);
    const had = items.filter((item) => next.has(item.name));
    field("items").value = [...new Set([...typed.current, ...had.map((i) => i.name)])].join(", ");
    const total = had.reduce((sum, item) => sum + (item.price ?? 0), 0);
    if (total > 0) field("spend").value = String(total);
  };

  return (
    <div ref={box}>
      <div className="flex flex-wrap items-center gap-3">
        <label className={`btn btn-line min-h-10 text-sm ${busy ? "opacity-60" : "cursor-pointer"}`}>
          {busy ? <Spinner /> : <ScanText aria-hidden size={17} />}
          {busy ? "Reading the photo" : "Read it from a menu or bill"}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={busy}
            onChange={(event) => {
              const [file] = event.target.files ?? [];
              event.target.value = "";
              if (file) void read(file);
            }}
          />
        </label>
        <p role="status" className="text-sm font-medium text-bad empty:hidden">
          {error}
        </p>
      </div>
      {items.length > 0 && (
        <fieldset className="mt-3 rounded-lg border border-rule p-3">
          <legend className="px-1 text-sm font-semibold">Tick what you had</legend>
          <ul className="grid grid-cols-1 max-h-72 gap-x-6 overflow-y-auto sm:grid-cols-2">
            {items.map(({ name, price }) => (
              <li key={name}>
                <label className="flex min-h-10 cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    className="size-4 shrink-0 accent-ink"
                    checked={ticked.has(name)}
                    onChange={() => toggle(name)}
                  />
                  <span className="min-w-0 flex-1 leading-tight">{name}</span>
                  {price !== null && <span className="text-sm text-soft">{rupees(price)}</span>}
                </label>
              </li>
            ))}
          </ul>
        </fieldset>
      )}
    </div>
  );
}
