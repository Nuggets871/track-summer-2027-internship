"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ThemePicker } from "@/components/layout/theme-picker";

export function ThemeSettingsCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Thème</CardTitle>
        <CardDescription>Choisissez la couleur de l&apos;application et sa luminosité.</CardDescription>
      </CardHeader>
      <CardContent>
        <ThemePicker className="max-w-sm" />
      </CardContent>
    </Card>
  );
}
