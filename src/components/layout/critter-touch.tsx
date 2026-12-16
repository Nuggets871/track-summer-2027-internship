"use client";

import { useEffect } from "react";

/** The longest of the creatures' little scenes (the snail), in milliseconds. */
const SCENE_LENGTH = 5200;

/**
 * Plays a creature's little scene on each click, in every browser. Each
 * creature drawn in a scene or on a trunk carries the forest-touch class;
 * a click puts is-playing on it, which starts its animations (globals.css),
 * and takes it off once they are over. A click during the scene starts it
 * again from the beginning.
 */
export function CritterTouch() {
  useEffect(() => {
    const timers = new WeakMap<Element, number>();
    const play = (event: PointerEvent) => {
      const critter = (event.target as Element | null)?.closest?.(".forest-touch");
      if (!critter) return;
      critter.classList.remove("is-playing");
      // Reading a layout value makes the browser drop the old animations, so
      // adding the class back plays them from their start.
      void (critter as SVGGraphicsElement).getBoundingClientRect();
      critter.classList.add("is-playing");
      window.clearTimeout(timers.get(critter));
      timers.set(critter, window.setTimeout(() => critter.classList.remove("is-playing"), SCENE_LENGTH));
    };
    document.addEventListener("pointerdown", play);
    return () => document.removeEventListener("pointerdown", play);
  }, []);
  return null;
}
