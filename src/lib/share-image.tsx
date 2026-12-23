import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { Category } from "./categories";
import type { LatLng } from "./geo";
import { sketchRoute } from "./sketch";

export const shareImageSize = { width: 1200, height: 630 };

// The image renderer does not read stylesheets, so these repeat globals.css.
const BOARD = "#12161c";
const WHITE = "#f4f6f8";
const SOFT = "#a9b4c2";
const SIGNAL = "#ffc800";
const LINE: Record<Category, string> = {
  cafe: "#3bb3c9",
  restaurant: "#ff7070",
  quick_bite: "#f59244",
  dessert: "#ea74b6",
  bar: "#a48df5",
};

type Stop = LatLng & { category: Category; kind: "place" | "kiosk" };

/** The picture shown when a page is shared in a chat or a feed: a departure board. */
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
  const font = await readFile(join(process.cwd(), "assets/fonts/bricolage-grotesque-800.woff"));
  const box = { width: 1072, height: 250, padding: 30 };
  const points = sketchRoute(stops, box);

  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "52px 64px 56px",
        background: BOARD,
        color: WHITE,
      }}
    >
      <svg width={box.width} height={box.height} viewBox={`0 0 ${box.width} ${box.height}`} fill="none">
        <polyline
          points={points.map((p) => `${p.x},${p.y}`).join(" ")}
          stroke={SIGNAL}
          strokeWidth={13}
          strokeLinejoin="round"
          strokeLinecap="round"
        />
        {points.map((p, i) => {
          const shared = { fill: WHITE, stroke: LINE[stops[i].category], strokeWidth: 9 };
          return stops[i].kind === "place" ? (
            <circle key={i} cx={p.x} cy={p.y} r={15} {...shared} />
          ) : (
            <rect key={i} x={p.x - 14} y={p.y - 14} width={28} height={28} rx={5} {...shared} />
          );
        })}
      </svg>
      <div style={{ display: "flex", flexDirection: "column" }}>
        <div
          style={{
            display: "block",
            fontSize: title.length > 44 ? 62 : 80,
            lineHeight: 1,
            letterSpacing: "-0.03em",
            fontFamily: "Bricolage",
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
            {facts && <span style={{ color: WHITE }}>{facts}</span>}
          </div>
          <span style={{ fontFamily: "Bricolage", fontSize: 44, color: SIGNAL }}>brewing</span>
        </div>
      </div>
    </div>,
    { ...shareImageSize, fonts: [{ name: "Bricolage", data: font, weight: 800, style: "normal" }] },
  );
}
