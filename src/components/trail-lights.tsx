"use client";

import { useEffect, useRef } from "react";

const lightsIn = (element: Element) =>
  element.getAnimations({ subtree: true }).filter((a) => a instanceof CSSAnimation);

function runLights(element: Element) {
  for (const light of lightsIn(element)) {
    light.currentTime = 0;
    light.play();
  }
}

/**
 * Goes around a trail's line, and its map if it has one. The light that runs from
 * the first stop to the last is CSS (`light-stop`), so it needs no script. This
 * keeps it waiting while the line is off screen, and runs it again when someone
 * clicks a part of the trail marked `data-light`.
 */
export function TrailLights({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const line = root.current?.querySelector("ol");
    if (!line) return;
    let waiting = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[entries.length - 1].isIntersecting) {
          waiting = true;
          for (const light of lightsIn(line)) {
            light.pause();
            light.currentTime = 0;
          }
          return;
        }
        if (waiting) runLights(line);
        observer.disconnect();
      },
      { rootMargin: "0px 0px -15% 0px" },
    );
    observer.observe(line);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={root}
      className={className}
      onClick={(event) => {
        if ((event.target as Element).closest("[data-light]")) runLights(event.currentTarget);
      }}
    >
      {children}
    </div>
  );
}
