import { Home, Briefcase, User, Settings, Bot, FolderOpen, BarChart3, ShieldCheck, type LucideIcon } from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

// The applications first, the daily work; then the agent that brings new
// leads, the documents, and the results last.
export const NAV_ITEMS: NavItem[] = [
  { label: "Accueil", href: "/", icon: Home },
  { label: "Candidatures", href: "/opportunities", icon: Briefcase },
  { label: "Agent IA", href: "/agent", icon: Bot },
  { label: "Documents", href: "/documents", icon: FolderOpen },
  { label: "Bilan", href: "/stats", icon: BarChart3 },
  { label: "Profil", href: "/profile", icon: User },
];

/** What waits on an entry, shown as a count next to it: the leads to sort. */
export type NavBadges = Partial<Record<string, number>>;

export const SETTINGS_NAV_ITEM: NavItem = { label: "Paramètres", href: "/settings", icon: Settings };

/** Only rendered for an account with the administrator flag. The page behind
 * it checks the flag again (see requireAdmin). */
export const ADMIN_NAV_ITEM: NavItem = { label: "Administration", href: "/admin", icon: ShieldCheck };
