"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ArrowRightLeft, Copy, Pencil, Plus, Trash2, UserRound } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Avatar } from "@/components/ui/avatar";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createProfile, deleteProfile, renameProfile, switchProfile } from "@/lib/actions/profiles";
import type { ProfileSummary } from "@/lib/data/profile";

type Props = {
  profiles: ProfileSummary[];
  activeProfileId: string;
  initialCreateOpen?: boolean;
};

export function ProfilesManager({ profiles, activeProfileId, initialCreateOpen = false }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [createOpen, setCreateOpen] = useState(initialCreateOpen);
  const [name, setName] = useState("");
  const [duplicate, setDuplicate] = useState(false);
  const [renaming, setRenaming] = useState<ProfileSummary | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deleting, setDeleting] = useState<ProfileSummary | null>(null);

  // The switcher links here with ?new=1; the page remounts this component when
  // that signal changes (see the `key` on ProfilesPage). Dropping the param on
  // close makes the same link work again.
  const closeCreate = (open: boolean) => {
    setCreateOpen(open);
    if (!open && initialCreateOpen) router.replace("/profiles");
  };

  const create = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error("Donne un nom à ce profil.");
      return;
    }
    startTransition(async () => {
      try {
        await createProfile({ name: trimmed, duplicateCurrent: duplicate });
        setCreateOpen(false);
        if (initialCreateOpen) router.replace("/profiles");
        setName("");
        setDuplicate(false);
        toast.success(`Profil « ${trimmed} » créé et activé`);
        router.refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Création impossible");
      }
    });
  };

  const activate = (profile: ProfileSummary) => {
    if (profile.id === activeProfileId) return;
    startTransition(async () => {
      try {
        await switchProfile(profile.id);
        toast.success(`Profil actif : ${profile.name}`);
        router.refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Changement impossible");
      }
    });
  };

  const rename = () => {
    if (!renaming) return;
    const trimmed = renameValue.trim();
    if (!trimmed) {
      toast.error("Le nom ne peut pas être vide.");
      return;
    }
    startTransition(async () => {
      try {
        await renameProfile(renaming.id, trimmed);
        setRenaming(null);
        toast.success("Profil renommé");
        router.refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Renommage impossible");
      }
    });
  };

  const remove = () => {
    if (!deleting) return;
    startTransition(async () => {
      try {
        await deleteProfile(deleting.id);
        setDeleting(null);
        toast.success("Profil supprimé");
        router.refresh();
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Suppression impossible");
      }
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end">
        <Button onClick={() => setCreateOpen(true)}>
          <Plus /> Nouveau profil
        </Button>
      </div>

      <div className="flex flex-col gap-3">
        {profiles.map((profile) => {
          const isActive = profile.id === activeProfileId;
          return (
            <Card key={profile.id} className={isActive ? "border-primary/50 ring-1 ring-primary/20" : undefined}>
              <CardContent className="flex flex-wrap items-start gap-4 py-4">
                <Avatar name={profile.name} size={44} className="rounded-lg" />
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
                  <h2 className="truncate text-sm font-semibold text-foreground">{profile.name}</h2>
                  {isActive && <Badge variant="outline" className="border-primary/40 text-primary">Actif</Badge>}
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {isActive ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href="/profile">
                        <UserRound /> Ouvrir
                      </Link>
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => activate(profile)} disabled={pending}>
                      <ArrowRightLeft /> Activer
                    </Button>
                  )}
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Renommer ${profile.name}`}
                    onClick={() => {
                      setRenaming(profile);
                      setRenameValue(profile.name);
                    }}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Supprimer ${profile.name}`}
                    disabled={profiles.length <= 1}
                    onClick={() => setDeleting(profile)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Create */}
      <Dialog open={createOpen} onOpenChange={closeCreate}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nouveau profil</DialogTitle>
            <DialogDescription>Un espace de travail séparé, avec ses propres candidatures et son propre CV.</DialogDescription>
          </DialogHeader>
          <DialogBody className="flex flex-col gap-3 pb-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="profile-name" className="text-xs font-medium text-muted-foreground">
                Nom du profil
              </label>
              <Input
                id="profile-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex : Stages finance 2027"
                maxLength={60}
                autoFocus
                onKeyDown={(event) => {
                  if (event.key === "Enter") create();
                }}
              />
            </div>
            <label className="flex items-start gap-2.5 rounded-md border border-border p-2.5">
              <Checkbox checked={duplicate} onCheckedChange={(value) => setDuplicate(!!value)} className="mt-0.5" />
              <span>
                <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                  <Copy className="size-3.5" /> Reprendre mon profil actif
                </span>
                <span className="block text-xs text-muted-foreground">
                  Copie l&apos;identité, le CV, les compétences, les langues et la lettre de référence. Les opportunités, pistes et
                  documents ne sont pas copiés.
                </span>
              </span>
            </label>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => closeCreate(false)}>
              Annuler
            </Button>
            <Button onClick={create} disabled={pending}>
              Créer et activer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Rename */}
      <Dialog open={!!renaming} onOpenChange={(open) => !open && setRenaming(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Renommer le profil</DialogTitle>
          </DialogHeader>
          <DialogBody className="pb-4">
            <Input
              value={renameValue}
              onChange={(event) => setRenameValue(event.target.value)}
              maxLength={60}
              autoFocus
              onKeyDown={(event) => {
                if (event.key === "Enter") rename();
              }}
            />
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenaming(null)}>
              Annuler
            </Button>
            <Button onClick={rename} disabled={pending}>
              Enregistrer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete */}
      <Dialog open={!!deleting} onOpenChange={(open) => !open && setDeleting(null)}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Supprimer « {deleting?.name} » ?</DialogTitle>
            <DialogDescription>
              Cette action est définitive. Toutes les opportunités (corbeille comprise), documents, pistes, analyses et l&apos;historique
              de recherche de ce profil seront supprimés.
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="pb-4">
            <div className="rounded-md border border-danger/30 bg-danger-soft/40 p-3 text-xs text-foreground">
              {deleting?.applicationCount ?? 0} opportunité{(deleting?.applicationCount ?? 0) > 1 ? "s" : ""} ·{" "}
              {deleting?.leadCount ?? 0} piste{(deleting?.leadCount ?? 0) > 1 ? "s" : ""} · {deleting?.documentCount ?? 0} document
              {(deleting?.documentCount ?? 0) > 1 ? "s" : ""} seront supprimés.
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleting(null)}>
              Annuler
            </Button>
            <Button variant="destructive" onClick={remove} disabled={pending}>
              <Trash2 /> Supprimer définitivement
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {pending && <p className="text-xs text-muted-foreground">Mise à jour…</p>}
    </div>
  );
}
