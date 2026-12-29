"use client";
import { useEffect } from "react";
import { useReportWebVitals } from "next/web-vitals";

function report({ name, value }: { name: string; value: number }) {
  console.info("Studio lab " + name + " " + value.toFixed(3));
  if (name !== "LCP") return;
  const resources = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
  const lead = document.querySelector<HTMLImageElement>(".frontispiece img");
  const request = resources.find(entry => entry.name === lead?.currentSrc);
  if (request) console.info("Studio lab lead start/first byte/end/bytes", Math.round(request.startTime),
    Math.round(request.responseStart), Math.round(request.responseEnd), request.transferSize);
  const sizes = { image: 0, script: 0, font: 0, paintings: 0, artworkBytes: 0 };
  for (const entry of resources) {
    const path = new URL(entry.name).pathname;
    if (path.startsWith("/media/")) {
      sizes.paintings++;
      sizes.artworkBytes += entry.transferSize;
    }
    if (entry.initiatorType === "img" || path.startsWith("/media/") || /\.(webp|png|jpe?g|avif|svg)$/i.test(path)) sizes.image += entry.transferSize;
    else if (path.endsWith(".js")) sizes.script += entry.transferSize;
    else if (path.endsWith(".woff2")) sizes.font += entry.transferSize;
  }
  console.info("Studio lab bytes " + JSON.stringify(sizes));
}

// Disposable loopback previews only. No requests, asset paths, account information or persistent identifiers.
export default function PreviewVitals() {
  useReportWebVitals(report);
  useEffect(() => {
    if (!("PerformanceObserver" in window) || !PerformanceObserver.supportedEntryTypes?.includes("layout-shift")) return;
    let total = 0;
    const observer = new PerformanceObserver(list => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
        if (shift.hadRecentInput) continue;
        total += shift.value;
        const { sources } = entry as PerformanceEntry & {
          sources?: { node?: Element; previousRect: DOMRectReadOnly; currentRect: DOMRectReadOnly }[];
        };
        if (shift.value > 0.005) console.info("Studio lab movement", Math.round(entry.startTime), shift.value.toFixed(4),
          sources?.map(({ node, previousRect, currentRect }) =>
            [node?.tagName, previousRect.x, previousRect.y, currentRect.x, currentRect.y].join(",")).join(" "));
      }
    });
    observer.observe({ type: "layout-shift", buffered: true });
    const firstInput = () => console.info("Studio lab unexpected shift sum " + total.toFixed(4));
    document.addEventListener("pointerdown", firstInput, {once: true});
    return () => {
      observer.disconnect();
      document.removeEventListener("pointerdown", firstInput);
    };
  }, []);
  return null;
}
