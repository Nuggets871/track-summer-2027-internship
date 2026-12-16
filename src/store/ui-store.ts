"use client";

import { create } from "zustand";

type AddMode = "link" | "description" | "spontaneous";

type UIState = {
  commandPaletteOpen: boolean;
  setCommandPaletteOpen: (open: boolean) => void;

  // The single "+ Add" entry point: paste a job URL/description. There is
  // deliberately only one thing to create from anywhere in the app.
  addOpportunityOpen: boolean;
  addOpportunityMode: AddMode;
  /** A link already pasted in the home page field: the dialog starts on it. */
  addOpportunityUrl: string;
  openAddOpportunity: (mode?: AddMode, url?: string) => void;
  closeAddOpportunity: () => void;
};

export const useUIStore = create<UIState>()((set) => ({
  commandPaletteOpen: false,
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),

  addOpportunityOpen: false,
  addOpportunityMode: "link",
  addOpportunityUrl: "",
  openAddOpportunity: (mode = "link", url = "") => set({ addOpportunityOpen: true, addOpportunityMode: mode, addOpportunityUrl: url }),
  closeAddOpportunity: () => set({ addOpportunityOpen: false, addOpportunityUrl: "" }),
}));
