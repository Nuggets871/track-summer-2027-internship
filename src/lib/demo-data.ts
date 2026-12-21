/**
 * The demo data (`npm run db:seed`) exists in development only. In production
 * every company is shared between real accounts, so wiping "demo" rows there
 * could reach someone's real applications.
 */
export function demoDataAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}
