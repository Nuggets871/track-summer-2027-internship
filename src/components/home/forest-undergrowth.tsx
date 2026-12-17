import type { CSSProperties } from "react";
import type { ForestAmbiance } from "@/lib/ambiance";
import { undergrowth, type UndergrowthPiece } from "@/lib/scenes/undergrowth";

/*
 * The forest of a phone: where the trunks have no room (below 768px, see
 * forest-trunks.tsx), it grows on the page itself. Every piece is decoration,
 * hidden from assistive technology, and lets the pointer through except on
 * the creatures that play a little scene when touched (forest-touch).
 */

type Anchor = { left?: number; right?: number };

/**
 * One piece, placed by its base line (y=0 in its drawing): `base` is where
 * that line sits from the top of the positioned parent, or `fromBottom` from
 * its bottom. Sideways, `anchor` places the edge of its box.
 */
function Piece({ piece, scale, base, fromBottom, anchor, className, style }: {
  piece: UndergrowthPiece;
  scale: number;
  base?: number;
  fromBottom?: number;
  anchor: Anchor;
  className?: string;
  style?: CSSProperties;
}) {
  const [, y, width, height] = piece.viewBox;
  const position: CSSProperties =
    fromBottom !== undefined ? { bottom: fromBottom - (y + height) * scale } : { top: (base ?? 0) + y * scale };
  const horizontal: CSSProperties = anchor.left !== undefined ? { left: anchor.left } : { right: anchor.right ?? 0 };
  return (
    <svg
      aria-hidden
      viewBox={piece.viewBox.join(" ")}
      width={width * scale}
      height={height * scale}
      className={`pointer-events-none absolute overflow-visible md:hidden ${className ?? ""}`}
      style={{ ...position, ...horizontal, ...style }}
      dangerouslySetInnerHTML={{ __html: piece.markup }}
    />
  );
}

/** Over the hero card: moss and mushrooms on its top edge, a family in its corner, a web in the other one. */
export function HeroUndergrowth({ ambiance }: { ambiance: ForestAmbiance }) {
  const pieces = undergrowth(ambiance);
  return (
    <>
      <Piece piece={pieces.web} scale={0.8} base={8} anchor={{ right: 2 }} className="z-10" />
      <Piece piece={pieces.heroMoss} scale={0.9} base={1} anchor={{ left: 14 }} className="z-10" />
      <Piece piece={pieces.heroFungi} scale={0.8} base={2} anchor={{ left: 118 }} className="z-10" />
      <Piece piece={pieces.cornerFungi} scale={0.6} fromBottom={0} anchor={{ right: 22 }} className="z-10" />
    </>
  );
}

/** On the list of applications: moss and mushrooms on its top line, a ladybug walking along it. */
export function RecentUndergrowth({ ambiance }: { ambiance: ForestAmbiance }) {
  const pieces = undergrowth(ambiance);
  return (
    <>
      {/* in the gap between the title and the link, so neither is covered */}
      <Piece piece={pieces.listMoss} scale={0.7} base={1} anchor={{ left: 122 }} />
      <Piece piece={pieces.listFungi} scale={0.5} base={3} anchor={{ left: 138 }} />
      <Piece piece={pieces.listCritter} scale={0.8} base={0} anchor={{ left: 70 }} />
    </>
  );
}

/**
 * The forest floor, fixed along the bottom of the screen: a fade into the
 * page, the band of ferns, and the stump on the left edge, half out of the
 * screen. The page keeps room for it at its end (see the app layout).
 */
export function ForestFloor({ ambiance }: { ambiance: ForestAmbiance }) {
  const pieces = undergrowth(ambiance);
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 z-10 h-[150px] overflow-hidden md:hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-background to-60%" />
      {/* its bottom edge 8px under the screen: the base line sits 122px above that */}
      <Piece piece={pieces.ground} scale={1} fromBottom={122} anchor={{ left: 0 }} />
      <Piece piece={pieces.stump} scale={0.68} fromBottom={16} anchor={{ left: -50 }} />
    </div>
  );
}
