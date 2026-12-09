"use client";

import { useTranslations } from "next-intl";
import { Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PrintButton() {
  const t = useTranslations();
  return (
    <Button variant="outline" className="h-11" onClick={() => window.print()}>
      <Printer /> {t("report.print")}
    </Button>
  );
}
