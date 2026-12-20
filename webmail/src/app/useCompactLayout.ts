import { useEffect, useState } from "react";

export const COMPACT_LAYOUT_QUERY = "(max-width: 767px), (max-height: 500px) and (orientation: landscape)";

function compactViewportFallback() {
  return window.innerWidth <= 767 || (window.innerHeight <= 500 && window.innerWidth > window.innerHeight);
}

export function useCompactLayout() {
  const [isCompact, setIsCompact] = useState(() =>
    typeof window !== "undefined" && (window.matchMedia?.(COMPACT_LAYOUT_QUERY).matches ?? compactViewportFallback()),
  );

  useEffect(() => {
    if (typeof window.matchMedia !== "function") {
      const update = () => setIsCompact(compactViewportFallback());
      window.addEventListener("resize", update);
      update();
      return () => window.removeEventListener("resize", update);
    }

    const query = window.matchMedia(COMPACT_LAYOUT_QUERY);
    const update = () => setIsCompact(query.matches);
    query.addEventListener("change", update);
    update();
    return () => query.removeEventListener("change", update);
  }, []);

  return isCompact;
}
