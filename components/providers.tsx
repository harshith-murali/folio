"use client";
import { ThemeProvider } from "next-themes";
import { Toaster } from "sonner";
import { Tooltip } from "radix-ui";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <Tooltip.Provider delayDuration={300} skipDelayDuration={100}>
        {children}
        <Toaster
          position="bottom-right"
          toastOptions={{
            classNames: {
              toast: "!bg-surface !text-foreground !border-border !shadow-pop !rounded-md !text-[13px]",
              description: "!text-muted-foreground",
            },
          }}
        />
      </Tooltip.Provider>
    </ThemeProvider>
  );
}
