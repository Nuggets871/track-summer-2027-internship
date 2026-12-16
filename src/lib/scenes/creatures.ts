/**
 * The living part of the forest scenes: the applications as figures one can
 * point at, and the small creatures around them.
 *
 * Everything moves with CSS (globals.css, the forest-* classes). Each
 * application is a plain link to its page. A click on a creature plays its
 * little scene, and a second click plays it again (critter-touch.tsx puts
 * the is-playing class on it): a family of mushrooms bounces and puffs
 * spores, the ladybug flies off and comes back, the snail hides in its
 * shell, the spider lets itself down, the owl wakes up.
 */
import { escapeXml, fmt } from "@/lib/scenes/svg-kit";
import { pivot } from "@/lib/scenes/moss-kit";

const INK = "#2b2522";

export type WingColors = { wing: string; wingDark: string; edge: string; body: string };

// ---------- the applications ----------

/** What a figure says about its application. */
export type StageDetail = { company: string; status: string; note: string };


/**
 * One application in the scene: a link to its page, with an invisible hit
 * zone so a small figure is easy to click.
 */
export function stage(applicationId: string, detail: StageDetail, inner: string, hit: [number, number, number]): string {
  const [hitX, hitY, radius] = hit;
  const label = `${detail.company}, ${detail.status.toLowerCase()}${detail.note ? `, ${detail.note}` : ""}`;
  return (
    `<a class="forest-stage" href="/opportunities/${escapeXml(applicationId)}" data-app="${escapeXml(applicationId)}" aria-label="${escapeXml(label)}">` +
    `<circle cx="${fmt(hitX)}" cy="${fmt(hitY)}" r="${fmt(radius)}" fill="transparent"/>${inner}</a>`
  );
}

// ---------- butterflies and lights ----------

function wingShape(colors: WingColors, spread: number): string {
  const upper = `M0 0 C${fmt(-6 * spread)} -14 ${fmt(-24 * spread)} -22 ${fmt(-28 * spread)} -14 C${fmt(-32 * spread)} -6 ${fmt(-18 * spread)} 0 0 2Z`;
  const lower = `M0 2 C${fmt(-14 * spread)} 4 ${fmt(-22 * spread)} 12 ${fmt(-17 * spread)} 18 C${fmt(-12 * spread)} 22 ${fmt(-4 * spread)} 12 0 4Z`;
  return (
    `<path d="${upper}" fill="${colors.wing}"/><path d="${lower}" fill="${colors.wingDark}"/>` +
    `<path d="M${fmt(-27 * spread)} -14 C${fmt(-24 * spread)} -19 ${fmt(-14 * spread)} -18 ${fmt(-8 * spread)} -12" fill="none" stroke="${colors.edge}" stroke-width="1.6" stroke-linecap="round"/>` +
    `<circle cx="${fmt(-22 * spread)}" cy="-12" r="1.6" fill="${colors.edge}"/><circle cx="${fmt(-14 * spread)}" cy="13" r="1.3" fill="${colors.edge}"/>`
  );
}

/** A butterfly whose wings beat around its body; a resting one opens and closes them slowly. */
export function flutteringButterfly(
  x: number,
  y: number,
  scale: number,
  colors: WingColors,
  { angle = 0, spread = 1, resting = false, delay = 0, bob = true, opacity = 1 }: { angle?: number; spread?: number; resting?: boolean; delay?: number; bob?: boolean; opacity?: number } = {},
): string {
  const wingClass = resting ? "forest-wing-rest" : "forest-wing";
  const style = ` style="animation-delay:${delay.toFixed(2)}s"`;
  const wing = wingShape(colors, spread);
  const body =
    `<g class="${wingClass}"${style}>${wing}</g><g class="${wingClass}"${style}><g transform="scale(-1 1)">${wing}</g></g>` +
    `<ellipse cx="0" cy="3" rx="1.6" ry="9" fill="${colors.body}"/>` +
    `<path d="M0 -5 Q-3 -12 -6 -15 M0 -5 Q3 -12 6 -15" fill="none" stroke="${colors.body}" stroke-width=".9"/>`;
  const inner = bob ? `<g class="forest-bob" style="animation-delay:${(delay * 1.7).toFixed(2)}s">${body}</g>` : body;
  return `<g transform="translate(${fmt(x)} ${fmt(y)}) rotate(${fmt(angle)}) scale(${fmt(scale)})"${opacity < 1 ? ` opacity="${opacity}"` : ""}>${inner}</g>`;
}

/** A firefly that drifts and blinks; `className` forest-chase makes it part of a trail. */
export function driftingFirefly(x: number, y: number, radius: number, color: string, gradientId: string, delay = 0, className = "forest-firefly"): string {
  return (
    `<g class="${className}" style="animation-delay:${delay.toFixed(2)}s,${(delay * 0.6).toFixed(2)}s">` +
    `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(radius * 4)}" fill="url(#${gradientId})"/>` +
    `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="${fmt(radius)}" fill="${color}"/></g>`
  );
}

/** A four-pointed star that twinkles. */
export function twinkle(x: number, y: number, size: number, color: string, delay = 0): string {
  const waist = size * 0.15;
  return (
    `<path class="forest-twinkle" style="animation-delay:${delay.toFixed(1)}s" d="M${fmt(x)} ${fmt(y - size)} Q${fmt(x + waist)} ${fmt(y - waist)} ${fmt(x + size)} ${fmt(y)} ` +
    `Q${fmt(x + waist)} ${fmt(y + waist)} ${fmt(x)} ${fmt(y + size)} Q${fmt(x - waist)} ${fmt(y + waist)} ${fmt(x - size)} ${fmt(y)} ` +
    `Q${fmt(x - waist)} ${fmt(y - waist)} ${fmt(x)} ${fmt(y - size)}Z" fill="${color}" opacity=".9"/>`
  );
}

/** A glow-worm in the moss, at night. */
export function glowworm(x: number, y: number, delay = 0, color = "#c9f5a8"): string {
  return (
    `<g class="forest-twinkle" style="animation-delay:${delay.toFixed(2)}s"><circle cx="${fmt(x)}" cy="${fmt(y)}" r="5" fill="${color}" opacity=".25"/>` +
    `<circle cx="${fmt(x)}" cy="${fmt(y)}" r="1.6" fill="${color}"/></g>`
  );
}

/**
 * A moth circling a light on a flat ellipse. A second, opposite rotation and
 * an inverse squash keep it upright and undistorted all the way round.
 */
export function moth(centerX: number, centerY: number, radius: number, size: number, colors: WingColors, { delay = 0, duration = 9, reverse = false } = {}): string {
  const flatten = 0.55;
  const timing = `animation-delay:${delay.toFixed(2)}s;animation-duration:${duration}s`;
  const inner = flutteringButterfly(0, 0, size, colors, { angle: reverse ? 12 : -12, spread: 0.75, bob: false, delay });
  return (
    `<g transform="translate(${fmt(centerX)} ${fmt(centerY)}) scale(1 ${flatten})">` +
    `<g class="forest-orbit" style="${timing};animation-direction:${reverse ? "reverse" : "normal"}"><g transform="translate(${fmt(radius)} 0)">` +
    `<g class="forest-orbit" style="${timing};animation-direction:${reverse ? "normal" : "reverse"}"><g transform="scale(1 ${fmt(1 / flatten)})">${inner}</g></g>` +
    `</g></g></g>`
  );
}

// ---------- small creatures ----------

/**
 * A ladybug that crawls a little; clicked, it lifts its wing cases and flies
 * off and back. `flight` scales the take-off: [-1, 1] flies to the left.
 */
export function ladybug(x: number, y: number, size = 8, angle = 0, flight: [number, number] = [1, 1]): string {
  const legs = [-1, 1]
    .flatMap((side) => [-size * 0.3, size * 0.1, size * 0.5].map((offset) => `M${fmt(side * size * 0.55)} ${fmt(offset)} l${fmt(side * size * 0.45)} ${fmt(size * 0.12)}`))
    .join("");
  const half = (side: number) => {
    const spots = [
      [0.33, 0.35],
      [0.28, 0.85],
    ]
      .map(([spotX, spotY]) => `<circle cx="${fmt(side * spotX * size)}" cy="${fmt(spotY * size)}" r="${fmt(size * 0.13)}" fill="${INK}"/>`)
      .join("");
    const shell =
      `<path d="M0 0 C${fmt(side * size * 0.75)} ${fmt(size * 0.05)} ${fmt(side * size * 0.75)} ${fmt(size * 1.1)} 0 ${fmt(size * 1.25)}Z" fill="#d9483b"/>` +
      `${spots}<ellipse cx="${fmt(side * size * 0.25)}" cy="${fmt(size * 0.22)}" rx="${fmt(size * 0.12)}" ry="${fmt(size * 0.08)}" fill="#fff" opacity=".55"/>`;
    return `<g transform="translate(0 ${fmt(-size * 0.42)})"><g class="${side < 0 ? "forest-elytron-left" : "forest-elytron-right"}">${shell}</g></g>`;
  };
  const wings = [-1, 1]
    .map(
      (side) =>
        `<ellipse cx="${fmt(side * size * 0.75)}" cy="${fmt(size * 0.2)}" rx="${fmt(size * 0.7)}" ry="${fmt(size * 0.32)}" fill="#f4f1ea" stroke="#c8beb0" stroke-width=".5" ` +
        `transform="rotate(${side * 25} ${fmt(side * size * 0.75)} ${fmt(size * 0.2)})"/>`,
    )
    .join("");
  const bug =
    `<path d="${legs}" stroke="${INK}" stroke-width=".9" stroke-linecap="round"/>` +
    `<g class="forest-ladybug-wings"><g class="forest-buzz">${wings}</g></g>` +
    `<circle cy="${fmt(-size * 0.62)}" r="${fmt(size * 0.36)}" fill="${INK}"/>` +
    `<ellipse cy="${fmt(size * 0.12)}" rx="${fmt(size * 0.6)}" ry="${fmt(size * 0.68)}" fill="${INK}"/>` +
    half(-1) +
    half(1);
  const [flightX, flightY] = flight;
  return (
    `<g transform="translate(${fmt(x)} ${fmt(y)})"><g class="forest-ladybug forest-touch" aria-label="Coccinelle">` +
    `<circle r="${fmt(size * 1.8)}" fill="transparent"/>` +
    `<g transform="scale(${flightX} ${flightY})"><g class="forest-takeoff"><g transform="scale(${flightX} ${flightY})"><g transform="rotate(${angle})"><g class="forest-crawl">${bug}</g></g></g></g></g></g></g>`
  );
}

/** An ant seen from the side, walking back and forth on the line y. */
export function ant(x: number, y: number, size = 6, { facing = 1, reach = 8, pace = 9, delay = 0, color = "#3a2621" } = {}): string {
  const lift = size * 0.5;
  const legs = [
    [-0.14, -0.32],
    [0, 0.05],
    [0.14, 0.38],
  ]
    .map(([offset, legReach]) => {
      const hipX = offset * size;
      return `M${fmt(hipX)} ${fmt(-lift)} L${fmt(hipX + legReach * size * 0.6)} ${fmt(-lift - size * 0.2)} L${fmt(hipX + legReach * size)} 0`;
    })
    .join("");
  const body =
    `<path d="${legs}" stroke="${color}" stroke-width="${fmt(Math.max(0.7, size * 0.09))}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>` +
    `<g class="forest-ant-step">` +
    `<ellipse cx="${fmt(-size * 0.62)}" cy="${fmt(-lift - size * 0.04)}" rx="${fmt(size * 0.36)}" ry="${fmt(size * 0.27)}" fill="${color}" transform="rotate(-12 ${fmt(-size * 0.62)} ${fmt(-lift)})"/>` +
    `<circle cx="${fmt(-size * 0.25)}" cy="${fmt(-lift)}" r="${fmt(size * 0.08)}" fill="${color}"/>` +
    `<ellipse cx="${fmt(size * 0.02)}" cy="${fmt(-lift - size * 0.02)}" rx="${fmt(size * 0.2)}" ry="${fmt(size * 0.11)}" fill="${color}"/>` +
    `<ellipse cx="${fmt(size * 0.36)}" cy="${fmt(-lift - size * 0.08)}" rx="${fmt(size * 0.15)}" ry="${fmt(size * 0.13)}" fill="${color}"/>` +
    `<path d="M${fmt(size * 0.44)} ${fmt(-lift - size * 0.18)} L${fmt(size * 0.56)} ${fmt(-lift - size * 0.5)} L${fmt(size * 0.78)} ${fmt(-lift - size * 0.38)}" stroke="${color}" stroke-width="${fmt(Math.max(0.6, size * 0.07))}" fill="none" stroke-linecap="round"/>` +
    `<ellipse cx="${fmt(-size * 0.7)}" cy="${fmt(-lift - size * 0.14)}" rx="${fmt(size * 0.12)}" ry="${fmt(size * 0.06)}" fill="#fff" opacity=".35"/></g>`;
  return (
    `<g transform="translate(${fmt(x)} ${fmt(y)}) scale(${facing} 1)">` +
    `<g class="forest-ant-walk" style="--reach:${reach}px;--pace:${pace}s;animation-delay:${delay.toFixed(2)}s">${body}</g></g>`
  );
}

/** A snail creeping very slowly on the line y; clicked, it hides in its shell. */
export function snail(x: number, y: number, size = 12, facing = 1): string {
  const unit = size;
  const body =
    `<path d="M${fmt(-unit * 1.05)} 0 L${fmt(unit * 0.62)} 0 C${fmt(unit * 0.82)} 0 ${fmt(unit * 0.92)} ${fmt(-unit * 0.2)} ${fmt(unit * 0.9)} ${fmt(-unit * 0.52)} ` +
    `C${fmt(unit * 0.88)} ${fmt(-unit * 0.7)} ${fmt(unit * 0.66)} ${fmt(-unit * 0.72)} ${fmt(unit * 0.6)} ${fmt(-unit * 0.48)} C${fmt(unit * 0.55)} ${fmt(-unit * 0.3)} ${fmt(unit * 0.3)} ${fmt(-unit * 0.26)} 0 ${fmt(-unit * 0.24)} ` +
    `C${fmt(-unit * 0.6)} ${fmt(-unit * 0.22)} ${fmt(-unit * 0.95)} ${fmt(-unit * 0.12)} ${fmt(-unit * 1.05)} 0Z" fill="#d9c6b2"/>` +
    `<path d="M${fmt(-unit)} 0 L${fmt(unit * 0.7)} 0" stroke="#bda88f" stroke-width="1.2" stroke-linecap="round"/>`;
  const feelers =
    `<path d="M${fmt(unit * 0.72)} ${fmt(-unit * 0.66)} Q${fmt(unit * 0.78)} ${fmt(-unit * 0.95)} ${fmt(unit * 0.9)} ${fmt(-unit * 1.08)}M${fmt(unit * 0.84)} ${fmt(-unit * 0.6)} Q${fmt(unit * 0.98)} ${fmt(-unit * 0.82)} ${fmt(unit * 1.12)} ${fmt(-unit * 0.9)}" stroke="#bda88f" stroke-width="1.1" fill="none" stroke-linecap="round"/>` +
    `<circle cx="${fmt(unit * 0.9)}" cy="${fmt(-unit * 1.08)}" r="${fmt(unit * 0.06)}" fill="#6b5545"/><circle cx="${fmt(unit * 1.12)}" cy="${fmt(-unit * 0.9)}" r="${fmt(unit * 0.06)}" fill="#6b5545"/>`;
  const shell =
    `<circle cx="${fmt(-unit * 0.22)}" cy="${fmt(-unit * 0.62)}" r="${fmt(unit * 0.5)}" fill="#c98a5e"/>` +
    `<circle cx="${fmt(-unit * 0.26)}" cy="${fmt(-unit * 0.66)}" r="${fmt(unit * 0.34)}" fill="#d9a073"/>` +
    `<circle cx="${fmt(-unit * 0.3)}" cy="${fmt(-unit * 0.7)}" r="${fmt(unit * 0.17)}" fill="#c98a5e"/>` +
    `<circle cx="${fmt(-unit * 0.32)}" cy="${fmt(-unit * 0.72)}" r="${fmt(unit * 0.06)}" fill="#8f5a3a"/>` +
    `<path d="M${fmt(-unit * 0.62)} ${fmt(-unit * 0.85)} A${fmt(unit * 0.5)} ${fmt(unit * 0.5)} 0 0 1 0 ${fmt(-unit * 1.05)}" stroke="#fff" stroke-width="1.2" fill="none" opacity=".45" stroke-linecap="round"/>`;
  const soft = pivot(unit * 0.7, -unit * 0.62, "forest-feelers", feelers) + body;
  return (
    `<g transform="translate(${fmt(x)} ${fmt(y)}) scale(${facing} 1)"><g class="forest-snail forest-touch" aria-label="Escargot"><g class="forest-creep">` +
    `<circle cx="0" cy="${fmt(-unit * 0.5)}" r="${fmt(unit * 1.3)}" fill="transparent"/>` +
    pivot(-unit * 0.22, -unit * 0.3, "forest-snail-body", soft) +
    shell +
    `</g></g></g>`
  );
}

/** A green beetle on the bark; touched, it scurries up and comes back. */
export function beetle(x: number, y: number, size = 10, angle = 0): string {
  const legs = [-1, 1]
    .flatMap((side) => [-size * 0.25, size * 0.15, size * 0.5].map((offset) => `M${fmt(side * size * 0.35)} ${fmt(offset)} q${fmt(side * size * 0.4)} ${fmt(-size * 0.05)} ${fmt(side * size * 0.55)} ${fmt(size * 0.3)}`))
    .join("");
  const antennae = `M${fmt(-size * 0.12)} ${fmt(-size * 0.95)} q${fmt(-size * 0.2)} ${fmt(-size * 0.35)} ${fmt(-size * 0.4)} ${fmt(-size * 0.4)}M${fmt(size * 0.12)} ${fmt(-size * 0.95)} q${fmt(size * 0.2)} ${fmt(-size * 0.35)} ${fmt(size * 0.4)} ${fmt(-size * 0.4)}`;
  const bug =
    `<path d="${legs}${antennae}" stroke="${INK}" stroke-width=".9" fill="none" stroke-linecap="round"/>` +
    `<ellipse cy="${fmt(-size * 0.75)}" rx="${fmt(size * 0.28)}" ry="${fmt(size * 0.24)}" fill="#24413a"/>` +
    `<ellipse cy="${fmt(size * 0.15)}" rx="${fmt(size * 0.42)}" ry="${fmt(size * 0.72)}" fill="#2f6b5a"/>` +
    `<path d="M0 ${fmt(-size * 0.5)} V${fmt(size * 0.85)}" stroke="#1d3a33" stroke-width=".8"/>` +
    `<ellipse cx="${fmt(-size * 0.18)}" cy="${fmt(-size * 0.05)}" rx="${fmt(size * 0.09)}" ry="${fmt(size * 0.35)}" fill="#8fd0b8" opacity=".7"/>`;
  return (
    `<g transform="translate(${fmt(x)} ${fmt(y)})"><g class="forest-beetle forest-touch" aria-label="Scarabée">` +
    `<circle r="${fmt(size * 1.6)}" fill="transparent"/><g class="forest-scurry"><g transform="rotate(${angle})">${bug}</g></g></g></g>`
  );
}

/** A bee wandering around a flower. */
export function bee(x: number, y: number, size = 10, angle = -12): string {
  const wings =
    `<ellipse cx="${fmt(-size * 0.45)}" cy="${fmt(-size * 0.55)}" rx="${fmt(size * 0.42)}" ry="${fmt(size * 0.26)}" fill="#fff" opacity=".85" transform="rotate(-30 ${fmt(-size * 0.45)} ${fmt(-size * 0.55)})"/>` +
    `<ellipse cx="${fmt(size * 0.1)}" cy="${fmt(-size * 0.6)}" rx="${fmt(size * 0.36)}" ry="${fmt(size * 0.22)}" fill="#fff" opacity=".75" transform="rotate(20 ${fmt(size * 0.1)} ${fmt(-size * 0.6)})"/>`;
  const body =
    `<g class="forest-buzz">${wings}</g>` +
    `<ellipse rx="${fmt(size * 0.62)}" ry="${fmt(size * 0.44)}" fill="#f2c14e"/>` +
    `<path d="M${fmt(-size * 0.12)} ${fmt(-size * 0.42)} v${fmt(size * 0.84)}M${fmt(size * 0.2)} ${fmt(-size * 0.4)} v${fmt(size * 0.8)}" stroke="${INK}" stroke-width="${fmt(size * 0.16)}"/>` +
    `<circle cx="${fmt(size * 0.62)}" r="${fmt(size * 0.24)}" fill="${INK}"/>` +
    `<path d="M${fmt(-size * 0.62)} 0 l${fmt(-size * 0.18)} 0" stroke="${INK}" stroke-width="1"/>`;
  return `<g transform="translate(${fmt(x)} ${fmt(y)})"><g class="forest-bee"><g transform="rotate(${angle})">${body}</g></g></g>`;
}

/** A dragonfly that hovers, darts away and comes back. */
export function dragonfly(x: number, y: number, size = 20, angle = -62): string {
  const wings = [-1, 1]
    .flatMap((side) =>
      [
        [-size * 0.32, -8],
        [-size * 0.12, 10],
      ].map(
        ([offset, tilt]) =>
          `<ellipse cx="${fmt(side * size * 0.55)}" cy="${fmt(offset)}" rx="${fmt(size * 0.55)}" ry="${fmt(size * 0.13)}" fill="#e4f1f4" stroke="#a9c9d2" stroke-width=".5" opacity=".85" ` +
          `transform="rotate(${side * tilt} ${fmt(side * size * 0.55)} ${fmt(offset)})"/>`,
      ),
    )
    .join("");
  const body =
    `<g class="forest-buzz">${wings}</g>` +
    `<path d="M0 ${fmt(-size * 0.2)} V${fmt(size * 0.95)}" stroke="#3d8a9a" stroke-width="${fmt(size * 0.1)}" stroke-linecap="round"/>` +
    `<ellipse cy="${fmt(-size * 0.25)}" rx="${fmt(size * 0.1)}" ry="${fmt(size * 0.16)}" fill="#2f6f80"/>` +
    `<circle cy="${fmt(-size * 0.48)}" r="${fmt(size * 0.11)}" fill="#2f6f80"/>`;
  return `<g transform="translate(${fmt(x)} ${fmt(y)})"><g class="forest-dart"><g transform="rotate(${angle})">${body}</g></g></g>`;
}

/**
 * An orb web with dew drops and a spider hanging below it; clicked, the
 * spider lets itself down on its thread and climbs back.
 */
export function spiderWeb(centerX: number, centerY: number, radius: number, { color = "#ffffff", spiderColor = "#3a2b2b" } = {}): string {
  const count = 9;
  const angleAt = (index: number) => (Math.PI * 2 * index) / count + 0.2;
  const spokes = Array.from({ length: count }, (_, index) => `M${fmt(centerX)} ${fmt(centerY)} L${fmt(centerX + Math.cos(angleAt(index)) * radius)} ${fmt(centerY + Math.sin(angleAt(index)) * radius)}`).join("");
  const spiral: string[] = [];
  const dew: string[] = [];
  for (let ring = 1; ring < 5; ring++) {
    const ringRadius = (radius * ring) / 5;
    const points = Array.from({ length: count + 1 }, (_, index) => [centerX + Math.cos(angleAt(index)) * ringRadius, centerY + Math.sin(angleAt(index)) * ringRadius]);
    spiral.push(
      `M${fmt(points[0][0])} ${fmt(points[0][1])}` +
        points
          .slice(1)
          .map(([pointX, pointY], index) => {
            const [previousX, previousY] = points[index];
            const middleX = (previousX + pointX) / 2;
            const middleY = (previousY + pointY) / 2;
            return ` Q${fmt(middleX + (centerX - middleX) * 0.08)} ${fmt(middleY + (centerY - middleY) * 0.08)} ${fmt(pointX)} ${fmt(pointY)}`;
          })
          .join(""),
    );
    for (let index = 0; index < count; index += 3) {
      const [dropX, dropY] = points[(index + ring) % count];
      dew.push(`<circle class="forest-dew" cx="${fmt(dropX)}" cy="${fmt(dropY)}" r="1.4" fill="#fff" style="animation-delay:${((index + ring) * 0.3).toFixed(1)}s"/>`);
    }
  }
  const hangX = centerX;
  const hangY = centerY + radius * 0.9;
  const threadLength = 16;
  const spiderLegs = [-1, 1].flatMap((side) => [0, 1, 2, 3].map((leg) => `M0 2 q${fmt(side * 4)} ${fmt(-3 + leg * 2)} ${fmt(side * 7)} ${fmt(1 + leg * 2.5)}`)).join("");
  return (
    `<g class="forest-spider forest-touch" aria-label="Araignée">` +
    `<circle cx="${fmt(hangX)}" cy="${fmt(hangY + threadLength + 4)}" r="12" fill="transparent"/>` +
    `<path d="${spokes}" stroke="${color}" stroke-width=".7" opacity=".55" fill="none"/>` +
    `<path d="${spiral.join("")}" stroke="${color}" stroke-width=".6" opacity=".5" fill="none"/>` +
    dew.join("") +
    `<g transform="translate(${fmt(hangX)} ${fmt(hangY)})"><g class="forest-thread" style="--stretch:${((threadLength + 46) / threadLength).toFixed(2)}">` +
    `<path d="M0 0 V${threadLength}" stroke="${color}" stroke-width=".7" opacity=".7"/></g></g>` +
    `<g class="forest-drop"><g transform="translate(${fmt(hangX)} ${fmt(hangY + threadLength)})"><g class="forest-dangle">` +
    `<path d="${spiderLegs}" stroke="${spiderColor}" stroke-width=".8" fill="none" stroke-linecap="round"/>` +
    `<circle r="2.4" fill="${spiderColor}"/><ellipse cy="5" rx="3.4" ry="4" fill="${spiderColor}"/><circle cx="-1" cy="4" r=".8" fill="#fff" opacity=".4"/>` +
    `</g></g></g></g>`
  );
}

/** A hollow in the trunk where an owl dozes and peeks; clicked, it wakes and looks around. */
export function owlHollow(x: number, y: number, size = 18, barkDark = "#1d1916"): string {
  const eyes = [-1, 1]
    .map((side) => {
      const eyeX = side * size * 0.32;
      return (
        `<circle cx="${fmt(eyeX)}" cy="0" r="${fmt(size * 0.24)}" fill="#f6c76a"/>` +
        `<g class="forest-pupil"><circle cx="${fmt(eyeX)}" cy="0" r="${fmt(size * 0.11)}" fill="#1a1410"/>` +
        `<circle cx="${fmt(eyeX - size * 0.04)}" cy="${fmt(-size * 0.05)}" r="${fmt(size * 0.035)}" fill="#fff"/></g>` +
        `<g transform="translate(${fmt(eyeX)} ${fmt(-size * 0.24)})"><g class="forest-eyelid"><rect x="${fmt(-size * 0.27)}" y="0" width="${fmt(size * 0.54)}" height="${fmt(size * 0.5)}" rx="${fmt(size * 0.1)}" fill="#6d5a4a"/></g></g>`
      );
    })
    .join("");
  const face =
    `<ellipse cx="0" cy="${fmt(size * 0.15)}" rx="${fmt(size * 0.72)}" ry="${fmt(size * 0.62)}" fill="#7a6553"/>` +
    `<path d="M${fmt(-size * 0.6)} ${fmt(-size * 0.35)} L${fmt(-size * 0.42)} ${fmt(-size * 0.62)} L${fmt(-size * 0.2)} ${fmt(-size * 0.38)}Z M${fmt(size * 0.6)} ${fmt(-size * 0.35)} L${fmt(size * 0.42)} ${fmt(-size * 0.62)} L${fmt(size * 0.2)} ${fmt(-size * 0.38)}Z" fill="#7a6553"/>` +
    eyes +
    `<path d="M${fmt(-size * 0.06)} ${fmt(size * 0.18)} L${fmt(size * 0.06)} ${fmt(size * 0.18)} L0 ${fmt(size * 0.32)}Z" fill="#e0a54a"/>`;
  return (
    `<g transform="translate(${fmt(x)} ${fmt(y)})"><g class="forest-owl forest-touch" aria-label="Chouette endormie">` +
    `<ellipse cx="0" cy="${fmt(size * 0.1)}" rx="${fmt(size * 1.05)}" ry="${fmt(size * 1.25)}" fill="${barkDark}"/>` +
    `<ellipse cx="0" cy="${fmt(size * 0.2)}" rx="${fmt(size * 0.9)}" ry="${fmt(size * 1.05)}" fill="#0f0c0a"/>${face}</g></g>`
  );
}
