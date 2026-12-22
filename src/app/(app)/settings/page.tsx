import Link from "next/link";
import { getAiKeyStatus } from "@/lib/actions/ai-settings";
import { getTrashedApplications } from "@/lib/data/applications";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AiSettingsForm } from "@/components/settings/ai-settings-form";
import { DocumentLanguageCard } from "@/components/settings/document-language-card";
import { getDocumentLanguage } from "@/lib/data/settings";
import { DataBackupPanel } from "@/components/settings/data-backup-panel";
import { demoDataAllowed } from "@/lib/demo-data";
import { ThemeSettingsCard } from "@/components/settings/theme-settings-card";
import { AmbianceSettingsCard } from "@/components/settings/ambiance-settings-card";
import { FairyCursorCard } from "@/components/settings/fairy-cursor-card";
import { getCurrentTheme } from "@/lib/data/theme";
import { getAmbiance } from "@/lib/ambiance";
import { TrashPanel } from "@/components/settings/trash-panel";

export const metadata = { title: "Paramètres" };

const TABS = ["ai", "documents", "appearance", "data"];

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const openTab = tab && TABS.includes(tab) ? tab : "ai";
  const [aiStatus, trashed, documentLanguage, look] = await Promise.all([getAiKeyStatus(), getTrashedApplications(), getDocumentLanguage(), getCurrentTheme()]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Paramètres"
        meta={
          <>
            Ton dossier candidat reste dans{" "}
            <Link href="/profile" className="text-primary hover:underline">
              Profil
            </Link>
            .
          </>
        }
      />

      <Tabs defaultValue={openTab}>
        <TabsList>
          <TabsTrigger value="ai">IA</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="appearance">Apparence</TabsTrigger>
          <TabsTrigger value="data">Données</TabsTrigger>
        </TabsList>
        <TabsContent value="ai" className="mt-5 max-w-3xl">
          <AiSettingsForm status={aiStatus} />
        </TabsContent>
        <TabsContent value="documents" className="mt-5 max-w-3xl">
          <DocumentLanguageCard initial={documentLanguage} />
        </TabsContent>
        <TabsContent value="appearance" className="mt-5">
          <div className="flex flex-col gap-4">
            <AmbianceSettingsCard current={look.ambiance} />
            <ThemeSettingsCard waiting={getAmbiance(look.ambiance).forcedMode !== null} />
            <FairyCursorCard initial={look.fairyCursor} />
          </div>
        </TabsContent>
        <TabsContent value="data" className="mt-5 max-w-3xl">
          <div className="flex flex-col gap-4">
            <DataBackupPanel showDemoData={demoDataAllowed()} />
            <TrashPanel
              items={trashed.map((application) => ({
                id: application.id,
                title: application.title,
                companyName: application.company.name,
                deletedAt: application.deletedAt,
              }))}
            />
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
