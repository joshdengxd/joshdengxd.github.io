"use client";

// The body of a post that has 3D models (PRD-0002, ticket #96). The HTML is the same string the build wrote; once the
// page has loaded, each `figure[data-model]` gets a "View in 3D" button over its still picture. Pressing it loads the
// viewer (model-viewer.ts, a dynamic import, so three.js is fetched only on that press) and shows the model in the
// picture's place. One viewer runs at a time. Without JavaScript the still picture is all there is.
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "../blog.module.css";
import type { Viewer } from "./model-viewer";

type Slot = { overlay: HTMLElement; help: HTMLElement; url: string; alt: string };

const CONTROLS_TEXT =
  "Drag to rotate. Scroll or pinch to zoom while the model has focus. Keys: arrows rotate, plus and minus zoom, Home resets, Escape shows the picture.";

const FAILED_TEXT = "The 3D model could not be shown.";

/** What a screen reader is told: the failure after a failed start, or that the model is loading. */
function statusText(active: boolean, anyActive: boolean, ready: boolean, failed: boolean): string {
  if (failed && !anyActive) {
    return FAILED_TEXT;
  }
  return active && !ready ? "Loading 3D model" : "";
}

function ModelFigure({
  slot,
  active,
  anyActive,
  failed,
  onStart,
  onStop,
  onFail,
}: {
  slot: Slot;
  active: boolean;
  anyActive: boolean;
  failed: boolean;
  onStart: () => void;
  onStop: () => void;
  onFail: () => void;
}) {
  const [ready, setReady] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const stopButton = useRef<HTMLButtonElement>(null);
  const wasActive = useRef(false);
  const helpId = useId();
  const stop = useRef(onStop);
  const fail = useRef(onFail);
  useEffect(() => {
    stop.current = onStop;
    fail.current = onFail;
  });

  useEffect(() => {
    if (!active) {
      return;
    }
    let cancelled = false;
    const abort = new AbortController();
    let viewer: Viewer | undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        stop.current();
      }
    };
    slot.overlay.addEventListener("keydown", onKeyDown);
    (async () => {
      try {
        const { startViewer } = await import("./model-viewer");
        const container = holder.current;
        if (!container || cancelled) {
          return;
        }
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const started = await startViewer(container, slot.url, { still, signal: abort.signal });
        if (cancelled) {
          started.dispose();
          return;
        }
        viewer = started;
        started.canvas.setAttribute("role", "group");
        started.canvas.setAttribute("aria-label", `3D model: ${slot.alt}`);
        started.canvas.setAttribute("aria-describedby", helpId);
        setReady(true);
        // Focus moves into the viewer unless the reader has gone elsewhere while it loaded.
        const here = document.activeElement;
        if (here === stopButton.current || here === document.body) {
          started.canvas.focus();
        }
      } catch {
        if (!cancelled) {
          fail.current();
          stop.current();
        }
      }
    })();
    return () => {
      slot.overlay.removeEventListener("keydown", onKeyDown);
      cancelled = true;
      abort.abort();
      viewer?.dispose();
      setReady(false);
    };
  }, [active, slot, helpId]);

  // The start button goes away when the viewer starts, so focus moves to Show picture (it cancels the load, too). After
  // the viewer stops, focus returns to the button that started it, but only when no other viewer has started meanwhile
  // (that one has the focus) and only when focus fell to the page because the focused button or canvas went away.
  useEffect(() => {
    if (active) {
      stopButton.current?.focus();
    } else if (wasActive.current && !anyActive && document.activeElement === document.body) {
      startButton.current?.focus();
    }
    wasActive.current = active;
  }, [active, anyActive]);

  return (
    <>
      {createPortal(
        active ? (
          <>
            <div ref={holder} className={styles.modelHolder} data-ready={ready} />
            <button
              ref={stopButton}
              type="button"
              className={`${styles.modelButton} ${styles.modelStop}`}
              onClick={onStop}
            >
              Show picture
            </button>
            {ready ? null : (
              <span className={`${styles.modelButton} ${styles.modelBadge}`} aria-hidden="true">
                Loading 3D model…
              </span>
            )}
          </>
        ) : (
          <button
            ref={startButton}
            type="button"
            className={styles.modelButton}
            aria-label={`View in 3D: ${slot.alt}`}
            onClick={() => {
              onStart();
            }}
          >
            View in 3D
          </button>
        ),
        slot.overlay,
      )}
      {createPortal(
        <>
          {active && ready ? (
            <p id={helpId} className={styles.modelHelp}>
              {CONTROLS_TEXT}
            </p>
          ) : null}
          {failed && !anyActive ? (
            <p className={styles.modelHelp} aria-hidden="true">
              {FAILED_TEXT}
            </p>
          ) : null}
          {/* A live region that stays in the page, so a screen reader announces the text when it changes. */}
          <span className="visually-hidden" role="status">
            {statusText(active, anyActive, ready, failed)}
          </span>
        </>,
        slot.help,
      )}
    </>
  );
}

export function PostBody({ html, className }: { html: string; className: string }) {
  const body = useRef<HTMLDivElement>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  // The figure whose viewer failed to start; any later start clears it, so a stale note never stays on the page.
  const [failedIndex, setFailedIndex] = useState<number | null>(null);

  useEffect(() => {
    const root = body.current;
    if (!root) {
      return;
    }
    const added: HTMLElement[] = [];
    const found: Slot[] = [];
    for (const figure of root.querySelectorAll<HTMLElement>("figure[data-model]")) {
      const plate = figure.firstElementChild;
      const url = figure.dataset.model;
      // The build writes the address; the check keeps anything else from ever reaching the loader.
      if (!(plate instanceof HTMLElement) || !url?.startsWith("/blog/")) {
        continue;
      }
      const picture = plate.querySelector("img");
      if (!picture) {
        continue;
      }
      const overlay = document.createElement("div");
      overlay.className = styles.modelOverlay;
      overlay.style.width = `${picture.getAttribute("width")}px`;
      overlay.style.aspectRatio = `${picture.getAttribute("width")} / ${picture.getAttribute("height")}`;
      plate.appendChild(overlay);
      const help = document.createElement("div");
      help.className = styles.modelHelpSlot;
      plate.after(help);
      added.push(overlay, help);
      found.push({ overlay, help, url, alt: picture.alt });
    }
    setSlots(found);
    return () => {
      added.forEach((node) => node.remove());
      setSlots([]);
    };
  }, [html]);

  return (
    <>
      <div
        ref={body}
        className={className}
        style={{ "--model-help": JSON.stringify(CONTROLS_TEXT) } as CSSProperties}
        dangerouslySetInnerHTML={{ __html: html }}
      />
      {slots.map((slot, index) => (
        <ModelFigure
          key={`${slot.url}-${index}`}
          slot={slot}
          active={activeIndex === index}
          anyActive={activeIndex !== null}
          failed={failedIndex === index}
          onStart={() => {
            setFailedIndex(null);
            setActiveIndex(index);
          }}
          onFail={() => setFailedIndex(index)}
          onStop={() => setActiveIndex((current) => (current === index ? null : current))}
        />
      ))}
    </>
  );
}
