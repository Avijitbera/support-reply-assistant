import "./globals.css";

export const metadata = {
  title: "Support Desk | Kelvin Operations",
  description: "A review workspace for support email triage and grounded reply drafts.",
};
export default function RootLayout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
