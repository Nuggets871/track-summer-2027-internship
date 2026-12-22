"use client";

import { useEffect } from "react";

const SPARKLE_COUNT = 6;
const SPARKLE_LIFETIME_MS = 650;

/**
 * The fairy's click: a few sparkles burst from the tip of her wand. Only
 * while the fairy cursor is on, only with a mouse, and never for someone who
 * asked their system for less motion. Each burst removes itself.
 */
export function FairySparkles() {
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onPointerDown = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || event.button !== 0) return;
      if (document.documentElement.dataset.cursor !== "fee" || reducedMotion.matches) return;

      const burst = document.createElement("span");
      burst.className = "fairy-burst";
      burst.setAttribute("aria-hidden", "true");
      burst.style.left = `${event.clientX}px`;
      burst.style.top = `${event.clientY}px`;
      for (let index = 0; index < SPARKLE_COUNT; index += 1) {
        const sparkle = document.createElement("span");
        const angle = (index / SPARKLE_COUNT) * Math.PI * 2 + Math.random() * 0.6;
        const distance = 14 + Math.random() * 12;
        sparkle.style.setProperty("--sparkle-x", `${Math.cos(angle) * distance}px`);
        sparkle.style.setProperty("--sparkle-y", `${Math.sin(angle) * distance}px`);
        sparkle.style.animationDelay = `${Math.random() * 60}ms`;
        burst.appendChild(sparkle);
      }
      document.body.appendChild(burst);
      window.setTimeout(() => burst.remove(), SPARKLE_LIFETIME_MS + 100);
    };
    document.addEventListener("pointerdown", onPointerDown, { capture: true, passive: true });
    return () => document.removeEventListener("pointerdown", onPointerDown, { capture: true });
  }, []);

  return null;
}
