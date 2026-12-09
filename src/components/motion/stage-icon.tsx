import { BadgeCheck, Inbox, PackageCheck, PauseCircle, Sparkles, WashingMachine, Wind, type LucideProps } from "lucide-react";

/** Lucide has no iron; this one matches its 24px / 2px-stroke style. */
function Iron(props: LucideProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...props}>
      <path d="M3 18h16a2 2 0 0 0 2-2v-1a6 6 0 0 0-6-6H9" />
      <path d="M3 18a9 9 0 0 1 6-9" />
      <path d="M9 9V6h8" />
      <path d="M8 14h1M12 14h1M16 14h1" />
    </svg>
  );
}

const ICONS: Record<string, React.ComponentType<LucideProps>> = {
  WAITING: Inbox,
  WASHING: WashingMachine,
  DRY_CLEANING: Sparkles,
  DRYING: Wind,
  IRONING: Iron,
  QC: BadgeCheck,
  ON_HOLD: PauseCircle,
  READY: PackageCheck,
  COLLECTED: PackageCheck,
};

/** The icon for a garment stage (decorative: always shown beside the stage's name). */
export function StageIcon({ stage, ...props }: { stage: string } & LucideProps) {
  const Icon = ICONS[stage] ?? Inbox;
  return <Icon aria-hidden {...props} />;
}
