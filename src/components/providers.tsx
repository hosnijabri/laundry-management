"use client";

import { useState } from "react";
import { ThemeProvider } from "next-themes";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Direction } from "radix-ui";
import { Toaster } from "@/components/ui/sonner";

export function Providers({ dir, children }: { dir: "rtl" | "ltr"; children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 5_000 } } }));
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <Direction.Provider dir={dir}>
        <QueryClientProvider client={client}>
          {children}
          <Toaster position="bottom-center" dir={dir} />
        </QueryClientProvider>
      </Direction.Provider>
    </ThemeProvider>
  );
}
