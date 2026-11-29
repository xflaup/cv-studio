import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CVMAKER by xflaup — Make a CV that feels like you",
  description: "An open-source creative CV builder with distinct layouts, live preview, photo support and downloadable PDF export.",
  applicationName: "CVMAKER",
  icons: {
    icon: "/favicon.svg",
  },
  authors: [{ name: "xflaup", url: "https://github.com/xflaup" }],
  creator: "xflaup",
  openGraph: {
    type: "website",
    title: "CVMAKER by xflaup",
    description: "An open-source creative CV and resume builder with multiple layouts, live preview and downloadable PDF export.",
    siteName: "CVMAKER by xflaup",
  },
  twitter: {
    card: "summary",
    title: "CVMAKER by xflaup",
    description: "An open-source creative CV and resume builder with downloadable PDF export.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
