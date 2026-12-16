import type { ForestAmbiance } from "@/lib/ambiance";
import { TRUNK_HEIGHT, TRUNK_VIEW_BOX, TRUNK_WIDTH, trunkDrawing, trunkFile, type TrunkSide } from "@/lib/scenes/trunks";

/**
 * The two mossy trunks on the sides of a forest ambiance, fixed to the window
 * edges and anchored at their roots. Each one is a cached picture (the bark
 * and the moss) with a layer of its own over it for what moves and answers a
 * click: ferns, mushrooms, a ladybug, a spider, an owl... The trunks only show
 * on a window wide enough for the page to step aside for them (see
 * .app-gutter in globals.css); below that they would cover the content.
 */
export function ForestTrunks({ ambiance }: { ambiance: ForestAmbiance }) {
  return (
    <div aria-hidden className="forest-trunks pointer-events-none fixed inset-0 z-10">
      {(["left", "right"] as TrunkSide[]).map((side) => (
        <div key={side} className={`forest-trunk forest-trunk-${side}`} style={{ backgroundImage: `url(/ambiance/${trunkFile(ambiance, side)})` }}>
          <svg
            className="forest-trunk-live"
            viewBox={TRUNK_VIEW_BOX}
            width={TRUNK_WIDTH}
            height={TRUNK_HEIGHT}
            dangerouslySetInnerHTML={{ __html: trunkDrawing(ambiance, side).live }}
          />
        </div>
      ))}
    </div>
  );
}
