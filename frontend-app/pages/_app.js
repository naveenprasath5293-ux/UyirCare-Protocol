import "@/styles/globals.css";
import { useRouter } from "next/router";
import Navbar from "@/components/Navbar";
import LiveMarketBanner from "@/components/LiveMarketBanner";
import BackgroundEffects from "@/components/BackgroundEffects";
import LoadingOverlay from "@/components/LoadingOverlay";
import RoleGate from "@/components/RoleGate";
import { ROUTE_ROLE_MAP } from "@/utils/authSession";

export default function App({ Component, pageProps }) {
  const router = useRouter();
  const requiredRole = ROUTE_ROLE_MAP[router.pathname] || null;

  return (
    <div className="relative min-h-screen">
      <BackgroundEffects />
      <LoadingOverlay />
      <Navbar />
      <LiveMarketBanner />
      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {requiredRole ? (
          <RoleGate requiredRole={requiredRole}>
            <Component {...pageProps} />
          </RoleGate>
        ) : (
          <Component {...pageProps} />
        )}
      </main>
    </div>
  );
}
