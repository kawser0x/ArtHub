import { Suspense } from "react";
import NavigationProgress from "../components/NavigationProgress";
import Toast from "../components/Toast";
import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "./globals.css";

export const metadata = {
  title: "ArtHub — Original art",
  description: "Explore original artwork by independent artists.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <Suspense fallback={null}>
          <NavigationProgress />
        </Suspense>
        <Toast />
      </body>
    </html>
  );
}
