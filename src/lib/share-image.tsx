import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { drawWindow, type GlassPalette } from "@/components/route-sketch";
import type { Category } from "./categories";
import type { LatLng } from "./geo";

export const shareImageSize = { width: 1200, height: 630 };

// The image renderer does not read stylesheets, so these repeat globals.css.
const PAPER = "#f8fbf6";
const INK = "#1b3833";
const SOFT = "#49625c";
const GARNET = "#8c2946";
const COLORS: GlassPalette = {
  lead: INK,
  gilt: "#e6ae35",
  milk: "#fffef8",
  glass: {
    cafe: "#9fd6cf",
    restaurant: "#f0a7a0",
    quick_bite: "#f8cb84",
    dessert: "#ebb1d0",
    bar: "#b3baf0",
    clear: "#f1f7ee",
    leaf: "#cbe5c9",
    butter: "#f9e8a9",
    sky: "#cfe0f5",
  },
  solid: {
    cafe: "#136b67",
    restaurant: "#ab2f37",
    quick_bite: "#a3530c",
    dessert: "#9c3573",
    bar: "#474da8",
  },
};

type Stop = LatLng & { category: Category; kind: "place" | "kiosk" };

/** The picture shown when a page is shared in a chat or a feed: the trail's own window. */
export async function shareImage({
  title,
  byline,
  facts,
  stops,
}: {
  title: string;
  byline: string;
  facts?: string;
  stops: Stop[];
}) {
  const font = await readFile(join(process.cwd(), "assets/fonts/texturina-800.ttf"));
  const box = { width: 1200, height: 330, padding: 68, scale: 2.4 };

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        background: PAPER,
        color: INK,
      }}
    >
      <svg width={box.width} height={box.height} viewBox={`0 0 ${box.width} ${box.height}`}>
        {drawWindow(stops, box, COLORS)}
      </svg>
      <div style={{ display: "flex", flexDirection: "column", padding: "0 64px 42px" }}>
        <div
          style={{
            display: "block",
            fontSize: title.length > 46 ? 56 : title.length > 32 ? 62 : 76,
            lineHeight: 1,
            letterSpacing: "-0.02em",
            fontFamily: "Texturina",
            lineClamp: 2,
          }}
        >
          {title}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
            marginTop: 26,
            fontSize: 30,
            color: SOFT,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span>{byline}</span>
            {facts && <span style={{ color: INK }}>{facts}</span>}
          </div>
          <span style={{ fontFamily: "Texturina", fontSize: 44, color: GARNET }}>brewing</span>
        </div>
      </div>
    </div>,
    { ...shareImageSize, fonts: [{ name: "Texturina", data: font, weight: 800, style: "normal" }] },
  );
}
