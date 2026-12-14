"use client";

import { useLayoutEffect, useRef, useState } from "react";

/** Moves a DOM node directly: the dragged card follows the pointer at every
 * pointer event, which a React state update per event would make sluggish. */
function setTransform(node: HTMLElement, value: string) {
  node.style.transform = value;
}

/**
 * Reordering a vertical list by dragging a handle, with the pointer (mouse,
 * pen or finger) or the keyboard (arrow keys on the focused handle).
 *
 * The list reorders while the item is dragged, not on release: the others
 * slide out of its way (a FLIP animation from their old place), so the person
 * sees the order they will get before letting go. Positions are read from
 * `offsetTop`, which transforms do not change, so an item still sliding never
 * confuses the computation.
 *
 * No library: one list of a few cards does not justify a drag-and-drop
 * dependency, and this keeps the handle accessible.
 */
export function useSortable<T>({
  items,
  keyOf,
  onReorder,
}: {
  items: T[];
  keyOf: (item: T) => string;
  onReorder: (items: T[]) => void;
}) {
  const nodes = useRef(new Map<string, HTMLElement>());
  const before = useRef<Map<string, number> | null>(null);
  const drag = useRef<{ key: string; pointerId: number; startY: number; startTop: number } | null>(null);
  const lastY = useRef(0);
  const [dragging, setDragging] = useState<string | null>(null);

  const snapshot = () => {
    const tops = new Map<string, number>();
    nodes.current.forEach((node, key) => tops.set(key, node.offsetTop));
    before.current = tops;
  };

  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= items.length) return;
    snapshot();
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onReorder(next);
  };

  // Keeps the dragged item under the pointer after a reorder moved its slot.
  const follow = () => {
    const current = drag.current;
    const node = current && nodes.current.get(current.key);
    if (!current || !node) return;
    setTransform(node, `translateY(${current.startTop + (lastY.current - current.startY) - node.offsetTop}px)`);
  };

  useLayoutEffect(() => {
    const tops = before.current;
    before.current = null;
    if (tops) {
      nodes.current.forEach((node, key) => {
        if (key === drag.current?.key) return;
        const old = tops.get(key);
        if (old === undefined || old === node.offsetTop) return;
        node.animate([{ transform: `translateY(${old - node.offsetTop}px)` }, { transform: "translateY(0)" }], {
          duration: 200,
          easing: "cubic-bezier(0.2, 0.8, 0.3, 1)",
        });
      });
    }
    follow();
  });

  const itemRef = (key: string) => (node: HTMLElement | null) => {
    if (node) nodes.current.set(key, node);
    else nodes.current.delete(key);
  };

  const handleProps = (key: string) => ({
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      const node = nodes.current.get(key);
      if (!node) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { key, pointerId: event.pointerId, startY: event.clientY, startTop: node.offsetTop };
      lastY.current = event.clientY;
      setDragging(key);
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const current = drag.current;
      if (!current || current.pointerId !== event.pointerId) return;
      lastY.current = event.clientY;
      follow();
      const node = nodes.current.get(current.key);
      if (!node) return;
      const center = current.startTop + (event.clientY - current.startY) + node.offsetHeight / 2;
      const from = items.findIndex((item) => keyOf(item) === current.key);
      // The new slot: how many other items have their middle above ours.
      const to = items.filter((item) => {
        const other = nodes.current.get(keyOf(item));
        return keyOf(item) !== current.key && other && other.offsetTop + other.offsetHeight / 2 < center;
      }).length;
      move(from, to);
    },
    onPointerUp: () => finish(),
    onPointerCancel: () => finish(),
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      const from = items.findIndex((item) => keyOf(item) === key);
      if (event.key === "ArrowUp") move(from, from - 1);
      else if (event.key === "ArrowDown") move(from, from + 1);
      else return;
      event.preventDefault();
    },
    // Inline, because the global rule gives every button the pointing hand.
    style: { touchAction: "none", cursor: dragging === key ? "grabbing" : "grab" } as React.CSSProperties,
  });

  const finish = () => {
    const current = drag.current;
    drag.current = null;
    setDragging(null);
    const node = current && nodes.current.get(current.key);
    if (!node) return;
    // Settles into its slot instead of jumping there.
    const offset = node.style.transform;
    setTransform(node, "");
    if (offset) {
      node.animate([{ transform: offset }, { transform: "translateY(0)" }], { duration: 160, easing: "ease-out" });
    }
  };

  return { itemRef, handleProps, dragging };
}
