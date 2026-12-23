"use client";

import { ImagePlus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { Spinner } from "./form";

export function PhotoUploader({ stopId, room }: { stopId: string; room: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, start] = useTransition();
  const [error, setError] = useState<string>();

  if (room <= 0) return <p className="text-sm text-soft">This stop has all the photos it can hold.</p>;

  const upload = async (files: FileList) => {
    setBusy(true);
    setError(undefined);
    try {
      for (const file of [...files].slice(0, room)) {
        const res = await fetch(`/api/photos?stop=${stopId}`, {
          method: "POST",
          body: await shrinkPhoto(file),
        });
        if (!res.ok) {
          const problem = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(problem?.error ?? "The photo did not upload. Try again.");
        }
      }
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy(false);
    start(() => router.refresh());
  };

  const working = busy || refreshing;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className={`btn btn-line ${working ? "opacity-60" : "cursor-pointer"}`}>
        {working ? <Spinner /> : <ImagePlus aria-hidden size={18} />}
        {working ? "Adding photos" : "Add photos"}
        <input
          type="file"
          accept="image/*"
          multiple
          className="sr-only"
          disabled={working}
          onChange={(event) => {
            const { files } = event.target;
            if (files?.length) void upload(files);
          }}
        />
      </label>
      <p role="status" className="text-sm font-medium text-bad empty:hidden">
        {error}
      </p>
    </div>
  );
}
