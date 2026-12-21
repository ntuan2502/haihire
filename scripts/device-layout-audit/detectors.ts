import type { Page } from "@playwright/test";
import type {
  DeviceProfile,
  LocaleCode,
  Severity,
  ThemeMode,
} from "./profiles.ts";

export interface RawFinding {
  severity: Severity;
  type:
    | "horizontal-page-overflow"
    | "table-overflow"
    | "clipped-tab"
    | "dialog-overflow"
    | "clipped-control"
    | "heading-truncated"
    | "sticky-chrome-heavy"
    | "header-overlap"
    | "dark-mode-white-surface"
    | "ultrawide-input-stretch"
    | "small-touch-target"
    | "chart-axis-overlap"
    | "runtime-error";
  detail: string;
  measurePx?: number;
  selectorHint?: string;
}

export interface AuditOccurrence {
  routeId: string;
  path: string;
  scenario: string;
  testCase: string;
  deviceId: string;
  deviceLabel: string;
  viewport: string;
  locale: LocaleCode;
  theme: ThemeMode;
  finding: RawFinding;
  screenshotPath?: string;
}

export interface GroupedFinding {
  key: string;
  severity: Severity;
  type: RawFinding["type"];
  routeId: string;
  path: string;
  scenario: string;
  testCase: string;
  worstMeasurePx: number;
  sampleDetail: string;
  sampleSelector?: string;
  affectedDevices: string[];
  affectedCombos: string[];
  occurrenceCount: number;
  screenshotPath?: string;
}

export interface EvalContext {
  device: DeviceProfile;
  theme: ThemeMode;
  isKanbanScrollExpected: boolean;
}

export async function evaluatePageLayout(
  page: Page,
  ctx: EvalContext,
): Promise<RawFinding[]> {
  return page.evaluate(
    ({ hasTouch, width, isDarkExpected, isKanbanScrollExpected }) => {
      const findings: Array<{
        severity: "P0" | "P1" | "P2";
        type:
          | "horizontal-page-overflow"
          | "table-overflow"
          | "clipped-tab"
          | "dialog-overflow"
          | "clipped-control"
          | "heading-truncated"
          | "sticky-chrome-heavy"
          | "header-overlap"
          | "dark-mode-white-surface"
          | "ultrawide-input-stretch"
          | "small-touch-target"
          | "chart-axis-overlap"
          | "runtime-error";
        detail: string;
        measurePx?: number;
        selectorHint?: string;
      }> = [];

      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const docEl = document.documentElement;

      const isVisible = (el: Element): boolean => {
        const htmlEl = el as HTMLElement;
        const style = window.getComputedStyle(htmlEl);
        if (
          style.display === "none" ||
          style.visibility === "hidden" ||
          Number.parseFloat(style.opacity) === 0
        ) {
          return false;
        }
        const rect = htmlEl.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
      };

      const labelOf = (el: Element): string => {
        const txt = (el.textContent || "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 40);
        const aria = el.getAttribute("aria-label");
        const tag = el.tagName.toLowerCase();
        const role = el.getAttribute("role");
        return `${tag}${role ? `[${role}]` : ""}${aria ? `(${aria})` : txt ? `("${txt}")` : ""}`;
      };

      const isInsideScrollableX = (el: Element): boolean => {
        let cur: HTMLElement | null = el.parentElement;
        while (cur && cur !== document.body && cur !== docEl) {
          const style = window.getComputedStyle(cur);
          if (
            (style.overflowX === "auto" || style.overflowX === "scroll") &&
            cur.scrollWidth > cur.clientWidth + 2
          ) {
            return true;
          }
          cur = cur.parentElement;
        }
        return false;
      };

      // 1. P0: Horizontal Page Overflow
      const pageOverflow = Math.round(docEl.scrollWidth - vw);
      if (pageOverflow > 2) {
        const offenders: string[] = [];
        for (const el of Array.from(
          document.querySelectorAll("main *, header *, section *"),
        )) {
          if (!isVisible(el)) continue;
          const r = el.getBoundingClientRect();
          if (r.right > vw + 3 && !isInsideScrollableX(el)) {
            offenders.push(`${labelOf(el)} right=${Math.round(r.right)}`);
            if (offenders.length >= 3) break;
          }
        }
        findings.push({
          severity: "P0",
          type: "horizontal-page-overflow",
          measurePx: pageOverflow,
          detail: `Page overflows horizontally by ${pageOverflow}px (${docEl.scrollWidth}px vs ${vw}px)${offenders.length > 0 ? ` — ${offenders.join(", ")}` : ""}`,
          selectorHint: offenders[0],
        });
      }

      // 2. P0: Table Overflow (unless intentionally inside Kanban board)
      if (!isKanbanScrollExpected) {
        for (const table of Array.from(document.querySelectorAll("table"))) {
          if (!isVisible(table)) continue;
          const wrapper = table.parentElement;
          const tRect = table.getBoundingClientRect();
          const wRect = wrapper ? wrapper.getBoundingClientRect() : tRect;
          const overflow = Math.round(
            table.scrollWidth - (wrapper ? wrapper.clientWidth : vw),
          );
          if (overflow > 4 || tRect.right > wRect.right + 4) {
            const delta = Math.max(
              overflow,
              Math.round(tRect.right - wRect.right),
            );
            findings.push({
              severity: "P0",
              type: "table-overflow",
              measurePx: delta,
              detail: `Visible <table> overflows wrapper by ${delta}px (table=${Math.round(table.scrollWidth)}px, wrap=${Math.round(wrapper ? wrapper.clientWidth : vw)}px)`,
              selectorHint: labelOf(table),
            });
          }
        }
      }

      // 3. P0: Clipped Tabs / Sub-tabs / Segmented Controls
      const tabContainers = Array.from(
        document.querySelectorAll('[role="tablist"], nav[aria-label]'),
      );
      for (const container of tabContainers) {
        if (!isVisible(container)) continue;
        // Skip main sidebar nav and breadcrumb navs
        if (container.closest('[data-slot="sidebar"]')) continue;
        const ariaLabel = container.getAttribute("aria-label") || "";
        if (
          container.getAttribute("data-slot") === "breadcrumb" ||
          container.querySelector('[data-slot="breadcrumb"]') ||
          /breadcrumb|đường dẫn/i.test(ariaLabel)
        ) {
          continue;
        }
        const cRect = container.getBoundingClientRect();
        const cStyle = window.getComputedStyle(container);
        const allowScroll =
          cStyle.overflowX === "auto" || cStyle.overflowX === "scroll";
        // Detect intentional scroll-cue chevron buttons placed beside a scrollable tab bar (never unrelated header actions)
        const parentEl = container.parentElement;
        const hasScrollCue =
          allowScroll &&
          Boolean(parentEl) &&
          parentEl!.tagName !== "HEADER" &&
          Array.from(parentEl!.children).some(
            (sib) =>
              sib !== container &&
              sib.tagName === "BUTTON" &&
              isVisible(sib) &&
              (sib.hasAttribute("data-scroll-cue") ||
                sib.getAttribute("aria-hidden") === "true" ||
                Boolean(sib.querySelector("svg"))),
          );
        const items = Array.from(
          container.querySelectorAll('a, button, [role="tab"]'),
        );
        for (const item of items) {
          if (!isVisible(item)) continue;
          const r = item.getBoundingClientRect();
          if (r.height < 22) {
            findings.push({
              severity: "P0",
              type: "clipped-tab",
              measurePx: Math.round(22 - r.height),
              detail: `Tab item collapsed vertically to ${Math.round(r.height)}px (<22px): ${labelOf(item)}`,
              selectorHint: labelOf(item),
            });
          }
          if (!allowScroll && r.right > cRect.right + 3) {
            findings.push({
              severity: "P0",
              type: "clipped-tab",
              measurePx: Math.round(r.right - cRect.right),
              detail: `Tab item clips right edge by ${Math.round(r.right - cRect.right)}px: ${labelOf(item)}`,
              selectorHint: labelOf(item),
            });
          } else if (
            allowScroll &&
            !hasScrollCue &&
            container.scrollWidth > container.clientWidth + 4 &&
            r.right > cRect.right + 3
          ) {
            findings.push({
              severity: "P0",
              type: "clipped-tab",
              measurePx: Math.round(
                container.scrollWidth - container.clientWidth,
              ),
              detail: `Tab bar hides overflow item with no scroll cue (${Math.round(container.scrollWidth - container.clientWidth)}px hidden): ${labelOf(item)}`,
              selectorHint: labelOf(item),
            });
            break;
          }
        }
      }

      // 4. P0: Open Dialog / Drawer Overflow
      for (const dialog of Array.from(
        document.querySelectorAll('[role="dialog"]'),
      )) {
        if (!isVisible(dialog)) continue;
        const r = dialog.getBoundingClientRect();
        const rightOvf = Math.round(r.right - vw);
        const leftOvf = Math.round(-r.left);
        const bottomOvf = Math.round(r.bottom - vh);
        const topOvf = Math.round(-r.top);
        const maxOvf = Math.max(rightOvf, leftOvf, bottomOvf, topOvf);
        if (maxOvf > 4) {
          findings.push({
            severity: "P0",
            type: "dialog-overflow",
            measurePx: maxOvf,
            detail: `Dialog exceeds viewport (L=${Math.round(r.left)}, R=${Math.round(r.right)}/${vw}, T=${Math.round(r.top)}, B=${Math.round(r.bottom)}/${vh})`,
            selectorHint: labelOf(dialog),
          });
        }
      }

      // 5. P0: Off-screen / Clipped Interactive Controls (header + main)
      const controls = Array.from(
        document.querySelectorAll(
          "header button, header a, main button, main input, main select",
        ),
      );
      let clippedControlCount = 0;
      for (const ctrl of controls) {
        if (!isVisible(ctrl)) continue;
        if (
          ctrl.closest('[data-slot="sidebar"]') ||
          ctrl.closest('[role="dialog"]')
        )
          continue;
        if (ctrl.hasAttribute("data-radix-focus-guard")) continue;
        const r = ctrl.getBoundingClientRect();
        if (r.width <= 1 || r.height <= 1) continue;
        if (isKanbanScrollExpected) continue;
        const inScrollableNav = Boolean(ctrl.closest('[role="tablist"], nav'));
        if (inScrollableNav && isInsideScrollableX(ctrl)) continue;
        // Skip pill strips that visibly advertise horizontal scrolling with a fade cue
        const hasScrollFadeCue =
          isInsideScrollableX(ctrl) &&
          Boolean(
            ctrl.parentElement?.parentElement?.querySelector(
              '[aria-hidden="true"].pointer-events-none',
            ),
          );
        if (hasScrollFadeCue) continue;
        if (r.right > vw + 4) {
          clippedControlCount += 1;
          if (clippedControlCount <= 2) {
            findings.push({
              severity: "P0",
              type: "clipped-control",
              measurePx: Math.round(r.right - vw),
              detail: `Control extends ${Math.round(r.right - vw)}px past viewport right edge: ${labelOf(ctrl)}`,
              selectorHint: labelOf(ctrl),
            });
          }
          continue;
        }
        // Check direct non-scrollable overflow:hidden/clip ancestor clipping
        let parent: HTMLElement | null = ctrl.parentElement;
        while (parent && parent !== document.body && parent !== docEl) {
          const ps = window.getComputedStyle(parent);
          if (ps.overflowX === "hidden" || ps.overflowX === "clip") {
            const pr = parent.getBoundingClientRect();
            if (r.right > pr.right + 4 && pr.width > 60) {
              clippedControlCount += 1;
              if (clippedControlCount <= 2) {
                findings.push({
                  severity: "P0",
                  type: "clipped-control",
                  measurePx: Math.round(r.right - pr.right),
                  detail: `Control clipped ${Math.round(r.right - pr.right)}px by ${labelOf(parent)}: ${labelOf(ctrl)}`,
                  selectorHint: labelOf(ctrl),
                });
              }
              break;
            }
          }
          parent = parent.parentElement;
        }
      }

      // 6. P1: Heading Truncation / Crushing
      for (const h of Array.from(
        document.querySelectorAll("main h1, main h2, main h3"),
      )) {
        if (!isVisible(h)) continue;
        if (h.closest('[role="dialog"]')) continue;
        const r = h.getBoundingClientRect();
        const style = window.getComputedStyle(h);
        if (
          (style.overflowX === "hidden" || style.textOverflow === "ellipsis") &&
          h.scrollWidth > h.clientWidth + 4
        ) {
          findings.push({
            severity: "P1",
            type: "heading-truncated",
            measurePx: Math.round(h.scrollWidth - h.clientWidth),
            detail: `Heading truncated horizontally by ${Math.round(h.scrollWidth - h.clientWidth)}px: ${labelOf(h)}`,
            selectorHint: labelOf(h),
          });
        } else {
          const lineHeight =
            Number.parseFloat(style.lineHeight) ||
            Number.parseFloat(style.fontSize) * 1.3;
          const approxLines =
            lineHeight > 0 ? Math.round(r.height / lineHeight) : 1;
          if (r.width > 0 && r.width < 120 && approxLines >= 4) {
            findings.push({
              severity: "P1",
              type: "heading-truncated",
              measurePx: Math.round(r.width),
              detail: `Heading crushed to ${Math.round(r.width)}px width (~${approxLines} lines): ${labelOf(h)}`,
              selectorHint: labelOf(h),
            });
          }
        }
      }

      // 7. P1: Sticky Chrome Height on Short Viewports + Header Overlap
      const headers = Array.from(document.querySelectorAll("header")).filter(
        isVisible,
      );
      for (const hdr of headers) {
        const hr = hdr.getBoundingClientRect();
        const hStyle = window.getComputedStyle(hdr);
        if (
          (hStyle.position === "sticky" || hStyle.position === "fixed") &&
          vh <= 650 &&
          hr.height > vh * 0.25
        ) {
          findings.push({
            severity: "P1",
            type: "sticky-chrome-heavy",
            measurePx: Math.round(hr.height),
            detail: `Sticky header takes ${Math.round(hr.height)}px (${Math.round((hr.height / vh) * 100)}%) of ${vh}px viewport height`,
            selectorHint: labelOf(hdr),
          });
        }
        const hButtons = Array.from(hdr.querySelectorAll("a, button")).filter(
          isVisible,
        );
        for (let i = 0; i < hButtons.length; i += 1) {
          for (let j = i + 1; j < hButtons.length; j += 1) {
            const a = hButtons[i];
            const b = hButtons[j];
            if (a.contains(b) || b.contains(a)) continue;
            const ra = a.getBoundingClientRect();
            const rb = b.getBoundingClientRect();
            const overlapX =
              Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
            const overlapY =
              Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
            if (overlapX > 3 && overlapY > 3) {
              findings.push({
                severity: "P1",
                type: "header-overlap",
                measurePx: Math.round(overlapX),
                detail: `Header controls overlap by ${Math.round(overlapX)}x${Math.round(overlapY)}px: ${labelOf(a)} vs ${labelOf(b)}`,
                selectorHint: labelOf(a),
              });
            }
          }
        }
      }

      // 8. P1: Dark Mode Surface Integrity
      if (isDarkExpected) {
        if (!docEl.classList.contains("dark")) {
          findings.push({
            severity: "P1",
            type: "dark-mode-white-surface",
            detail: `Dark mode requested but <html> is missing .dark class`,
          });
        } else {
          for (const el of Array.from(
            document.querySelectorAll(
              "main, main section, main article, main > div > div",
            ),
          )) {
            if (!isVisible(el)) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 200 || r.height < 80) continue;
            const bg = window.getComputedStyle(el).backgroundColor;
            if (bg === "rgb(255, 255, 255)") {
              findings.push({
                severity: "P1",
                type: "dark-mode-white-surface",
                measurePx: Math.round(r.width),
                detail: `Large pure-white surface (${Math.round(r.width)}x${Math.round(r.height)}px) detected in dark mode: ${labelOf(el)}`,
                selectorHint: labelOf(el),
              });
              break;
            }
          }
        }
      }

      // 9. P2: Ultrawide Input Stretch (1920px)
      if (width >= 1900) {
        for (const inp of Array.from(
          document.querySelectorAll(
            "main input[type='text'], main input[type='email'], main input:not([type]), main button[role='combobox']",
          ),
        )) {
          if (!isVisible(inp)) continue;
          const r = inp.getBoundingClientRect();
          if (r.width > 900) {
            findings.push({
              severity: "P2",
              type: "ultrawide-input-stretch",
              measurePx: Math.round(r.width),
              detail: `Standalone input/combobox stretches to ${Math.round(r.width)}px wide: ${labelOf(inp)}`,
              selectorHint: labelOf(inp),
            });
            break;
          }
        }
      }

      // 10. P2: Touch Target Minimum Height on Touch Devices (buttons/interactive controls; skip inline text links)
      if (hasTouch) {
        let tinyCount = 0;
        for (const btn of Array.from(
          document.querySelectorAll(
            "header button, main button, main a[role='button']",
          ),
        )) {
          if (!isVisible(btn)) continue;
          const r = btn.getBoundingClientRect();
          if (r.width >= 20 && r.height > 0 && r.height < 26) {
            tinyCount += 1;
            if (tinyCount === 1) {
              findings.push({
                severity: "P2",
                type: "small-touch-target",
                measurePx: Math.round(r.height),
                detail: `Interactive control height is ${Math.round(r.height)}px (<26px) on touch device: ${labelOf(btn)}`,
                selectorHint: labelOf(btn),
              });
            }
          }
        }
      }

      // 11. P1: Overlapping Recharts X-Axis Ticks
      for (const axis of Array.from(
        document.querySelectorAll(".recharts-xAxis"),
      )) {
        if (!isVisible(axis)) continue;
        const ticks = Array.from(
          axis.querySelectorAll(".recharts-cartesian-axis-tick text"),
        )
          .map((t) => ({
            txt: (t.textContent || "").trim(),
            r: t.getBoundingClientRect(),
          }))
          .filter((t) => t.txt.length > 0 && t.r.width > 0 && t.r.height > 0)
          .sort((a, b) => a.r.left - b.r.left);
        let worstOverlap = 0;
        let samplePair = "";
        for (let i = 1; i < ticks.length; i += 1) {
          const ov = ticks[i - 1].r.right - ticks[i].r.left;
          const vy =
            Math.min(ticks[i - 1].r.bottom, ticks[i].r.bottom) -
            Math.max(ticks[i - 1].r.top, ticks[i].r.top);
          if (ov > 2 && vy > 2 && ov > worstOverlap) {
            worstOverlap = Math.round(ov);
            samplePair = `"${ticks[i - 1].txt}" vs "${ticks[i].txt}"`;
          }
        }
        if (worstOverlap > 2) {
          findings.push({
            severity: "P1",
            type: "chart-axis-overlap",
            measurePx: worstOverlap,
            detail: `Chart X-axis labels overlap by ${worstOverlap}px (${samplePair})`,
            selectorHint: samplePair,
          });
        }
      }

      return findings;
    },
    {
      hasTouch: ctx.device.hasTouch,
      width: ctx.device.width,
      isDarkExpected: ctx.theme === "dark",
      isKanbanScrollExpected: ctx.isKanbanScrollExpected,
    },
  );
}
