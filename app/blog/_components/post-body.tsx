"use client";

// The body of a post that has 3D models (PRD-0002, ticket #96). The HTML is the same string the build wrote; once the
// page has loaded, each `figure[data-model]` gets a "View in 3D" button over its still picture. Pressing it loads the
// viewer (model-viewer.ts, a dynamic import, so three.js is fetched only on that press) and shows the model in the
// picture's place. One viewer runs at a time. Without JavaScript the still picture is all there is.
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import styles from "../blog.module.css";
import type { Viewer } from "./model-viewer";

type Slot = { overlay: HTMLElement; help: HTMLElement; url: string; alt: string };

const CONTROLS_TEXT =
  "Drag to rotate. Scroll or pinch to zoom while the model has focus. Keys: arrows rotate, plus and minus zoom, Home resets, Escape shows the picture.";

function ModelFigure({
  slot,
  active,
  onStart,
  onStop,
}: {
  slot: Slot;
  active: boolean;
  onStart: () => void;
  onStop: () => void;
}) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const holder = useRef<HTMLDivElement>(null);
  const startButton = useRef<HTMLButtonElement>(null);
  const wasActive = useRef(false);
  const helpId = useId();
  const stop = useRef(onStop);
  useEffect(() => {
    stop.current = onStop;
  });

  useEffect(() => {
    if (!active) {
      return;
    }
    let cancelled = false;
    let viewer: Viewer | undefined;
    (async () => {
      try {
        const { startViewer } = await import("./model-viewer");
        const container = holder.current;
        if (!container || cancelled) {
          return;
        }
        const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const started = await startViewer(container, slot.url, { still });
        if (cancelled) {
          started.dispose();
          return;
        }
        viewer = started;
        started.canvas.setAttribute("role", "group");
        started.canvas.setAttribute("aria-label", `3D model: ${slot.alt}`);
        started.canvas.setAttribute("aria-describedby", helpId);
        started.canvas.addEventListener("keydown", (event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            stop.current();
          }
        });
        setReady(true);
        started.canvas.focus();
      } catch {
        if (!cancelled) {
          setFailed(true);
          stop.current();
        }
      }
    })();
    return () => {
      cancelled = true;
      viewer?.dispose();
      setReady(false);
    };
  }, [active, slot.url, slot.alt, helpId]);

  // After the viewer stops, focus returns to the button that started it.
  useEffect(() => {
    if (wasActive.current && !active) {
      startButton.current?.focus();
    }
    wasActive.current = active;
  }, [active]);

  return (
    <>
      {createPortal(
        active ? (
          <>
            <div ref={holder} className={styles.modelHolder} data-ready={ready} />
            {ready ? (
              <button type="button" className={`${styles.modelButton} ${styles.modelStop}`} onClick={onStop}>
                Show picture
              </button>
            ) : (
              <span className={`${styles.modelButton} ${styles.modelBadge}`} role="status">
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
              setFailed(false);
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
          {failed && !active ? (
            <p className={styles.modelHelp} role="status">
              The 3D model could not be shown.
            </p>
          ) : null}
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
      if (!(plate instanceof HTMLElement) || !url) {
        continue;
      }
      const overlay = document.createElement("div");
      overlay.className = styles.modelOverlay;
      plate.appendChild(overlay);
      const help = document.createElement("div");
      help.className = styles.modelHelpSlot;
      plate.after(help);
      added.push(overlay, help);
      found.push({ overlay, help, url, alt: plate.querySelector("img")?.alt ?? "" });
    }
    setSlots(found);
    return () => {
      added.forEach((node) => node.remove());
      setSlots([]);
    };
  }, [html]);

  return (
    <>
      <div ref={body} className={className} dangerouslySetInnerHTML={{ __html: html }} />
      {slots.map((slot, index) => (
        <ModelFigure
          key={`${slot.url}-${index}`}
          slot={slot}
          active={activeIndex === index}
          onStart={() => setActiveIndex(index)}
          onStop={() => setActiveIndex((current) => (current === index ? null : current))}
        />
      ))}
    </>
  );
}
