"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ThemePicker } from "@/components/layout/theme-picker";

export function ThemeSettingsCard({ waiting = false }: { waiting?: boolean }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Thème</CardTitle>
        <CardDescription>
          {waiting
            ? "Gardés pour la jardinière : l'ambiance choisie a ses propres couleurs."
            : "Choisis la couleur de l'application et sa luminosité."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <ThemePicker className="max-w-sm" />
      </CardContent>
    </Card>
  );
}
