import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: "ONIT PMS (UI prototype)",
  description: "Redesigned ONIT PMS payroll interface. Clickable prototype with demo data only.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
};

// Light is the default. Sets the theme class before first paint to avoid a flash.
const themeScript = `
(function(){try{
  var t=localStorage.getItem('onit-theme')||'light';
  document.documentElement.classList.toggle('dark',t==='dark');
}catch(e){}})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-screen antialiased" suppressHydrationWarning>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
