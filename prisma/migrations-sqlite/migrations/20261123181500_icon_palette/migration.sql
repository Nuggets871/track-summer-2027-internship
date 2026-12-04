-- Which palette the tab icon follows.
--
-- One column per account, beside `theme`, so the choice survives a new
-- browser: the palette itself also lives in localStorage for an instant
-- paint, and is mirrored here when the account changes it.
--
-- NULL means the app's own rose, so existing accounts keep the icon they had.

ALTER TABLE "Setting" ADD COLUMN "iconPalette" TEXT;
