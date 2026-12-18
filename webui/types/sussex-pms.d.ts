export {};

declare global {
  interface Window {
    sussexPms?: {
      updater?: {
        status: () => Promise<{
          status: string;
          currentVersion: string;
          updateInfo?: { version?: string; releaseNotes?: string } | null;
          error?: string | null;
          hasTokenConfigured?: boolean;
        }>;
        check: () => Promise<{
          updateAvailable: boolean;
          currentVersion: string;
          latestVersion: string;
          updateInfo?: { releaseNotes?: string } | null;
        }>;
        download: () => Promise<{ success: boolean }>;
        install: () => Promise<{ success: boolean; message?: string }>;
        cancel: () => Promise<{ success: boolean }>;
        onProgress: (cb: (p: { percent: number; downloadedMB: string; totalMB: string }) => void) => () => void;
      };
    };
  }
}
