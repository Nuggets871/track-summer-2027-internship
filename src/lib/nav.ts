import { Home, Briefcase, User, Settings, Calendar, Inbox, BarChart3, ShieldCheck, type LucideIcon } from "lucide-react";

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
};

// Keep the primary navigation focused on the candidate's daily workflow.
export const NAV_ITEMS: NavItem[] = [
  { label: "Accueil", href: "/", icon: Home },
  { label: "Opportunités", href: "/opportunities", icon: Briefcase },
  { label: "Calendrier", href: "/calendar", icon: Calendar },
  { label: "Statistiques", href: "/stats", icon: BarChart3 },
  { label: "Pistes", href: "/inbox", icon: Inbox },
  { label: "Profil", href: "/profile", icon: User },
];

export const SETTINGS_NAV_ITEM: NavItem = { label: "Paramètres", href: "/settings", icon: Settings };

/** Only rendered for an account with the administrator flag. The page behind
 * it checks the flag again (see requireAdmin). */
export const ADMIN_NAV_ITEM: NavItem = { label: "Administration", href: "/admin", icon: ShieldCheck };

