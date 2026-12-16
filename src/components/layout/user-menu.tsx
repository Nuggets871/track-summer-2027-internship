import { getSessionUser } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/actions";
import { profileDisplayName } from "@/lib/data/profile";
import { UserMenuView } from "@/components/layout/user-menu-view";

/** Server side of the user menu: resolves the signed-in account. */
export async function UserMenu({ collapsed }: { collapsed: boolean }) {
  const user = await getSessionUser();
  if (!user) return null;
  return (
    <UserMenuView
      name={profileDisplayName(user)}
      email={user.email}
      isAdmin={user.isAdmin}
      collapsed={collapsed}
      signOutAction={signOut}
    />
  );
}
