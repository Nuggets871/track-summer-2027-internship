import Link from "next/link";
import { Folder, SplitFrame, type FolderTab } from "@/components/onboarding/folder-scene";

/** Leaves the journey for the home page, where the folder card waits. */
export function LaterLink({ label = "Plus tard" }: { label?: string }) {
  return (
    <Link href="/" className="rounded-[10px] px-2.5 py-1.5 text-[13px] font-medium text-muted-foreground hover:bg-surface-muted">
      {label}
    </Link>
  );
}

/** A step screen: the folder with this step's scene, and its panel. */
export function JourneyFrame({
  tabs,
  label,
  scene,
  overlay,
  later,
  children,
}: {
  tabs: FolderTab[];
  label: React.ReactNode;
  scene?: React.ReactNode;
  /** Drawn over the whole stage, outside the folder: confetti. */
  overlay?: React.ReactNode;
  later?: string;
  children: React.ReactNode;
}) {
  return (
    <SplitFrame
      corner={<LaterLink label={later} />}
      stage={
        <>
          {overlay}
          <Folder tabs={tabs} label={label}>
            {scene}
          </Folder>
        </>
      }
    >
      {children}
    </SplitFrame>
  );
}
