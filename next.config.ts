import type { NextConfig } from "next";

/** The dev VPS serves every project on its devctl port through Tailscale
 * Serve (here https://dev-vps.taile46247.ts.net:10006). Next.js blocks
 * cross-origin requests to its dev-only resources, the HMR websocket
 * included, unless the origin is listed here: without it the browser keeps
 * retrying wss://.../_next/hmr and every code change needs a manual reload.
 * The port is not part of the check, only the host.
 *
 * 127.0.0.1 is listed too: Next.js only trusts the literal `localhost` and
 * its subdomains by default, so opening http://127.0.0.1:<port> (from the VPS
 * itself or through an SSH tunnel) blocked the dev resources and the page
 * never hydrated. It is the loopback address, not a public origin. */
const DEV_ORIGINS = ["dev-vps.taile46247.ts.net", "100.67.120.68", "127.0.0.1"];

const nextConfig: NextConfig = {
  allowedDevOrigins: DEV_ORIGINS,

  // pdf-parse ships pdf.worker.mjs as a sibling file and resolves it with a
  // relative dynamic import at runtime. Bundling it into a single SSR chunk
  // (the default) breaks that resolution, so the worker file never gets
  // emitted next to the chunk, and pdfjs-dist's "fake worker" fallback fails
  // with "Cannot find module '.../pdf.worker.mjs'". Opting the package (and
  // its pdfjs-dist dependency) out of bundling makes Next use a native
  // Node `require`/`import` against the real node_modules files instead,
  // where the relative path resolves correctly.
  serverExternalPackages: ["pdf-parse", "pdfjs-dist"],

  // Former pages, kept reachable for a bookmark or an old link: the leads
  // moved into Agent IA, the calendar became a view of Candidatures.
  async redirects() {
    return [
      { source: "/inbox", destination: "/agent", permanent: false },
      { source: "/calendar", destination: "/opportunities?view=calendar", permanent: false },
    ];
  },
};

export default nextConfig;
