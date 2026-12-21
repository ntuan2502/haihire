import * as React from "react";

const MOBILE_BREAKPOINT = 768;
const LANDSCAPE_SHORT_HEIGHT = 480;

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState<boolean | undefined>(
    undefined,
  );

  React.useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const query = `(max-width: ${MOBILE_BREAKPOINT - 1}px), (max-height: ${LANDSCAPE_SHORT_HEIGHT}px)`;
    const mql = window.matchMedia(query);
    const onChange = () => {
      setIsMobile(
        window.innerWidth < MOBILE_BREAKPOINT ||
          window.innerHeight <= LANDSCAPE_SHORT_HEIGHT,
      );
    };
    mql.addEventListener("change", onChange);
    onChange();
    return () => mql.removeEventListener("change", onChange);
  }, []);

  return !!isMobile;
}
