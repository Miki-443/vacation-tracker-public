import { useEffect, useState } from "react";

import { EmployeeScheduler } from "./components/EmployeeScheduler";
import { AuthProvider } from "../../contexts/AuthContext";

function MobileLandscapeShell({ children }: { children: React.ReactNode }) {
  const [isPortrait, setIsPortrait] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    const mediaQuery = window.matchMedia("(orientation: portrait)");
    const updateOrientationState = () => {
      setIsPortrait(mediaQuery.matches);
    };

    updateOrientationState();
    mediaQuery.addEventListener("change", updateOrientationState);
    window.addEventListener("orientationchange", updateOrientationState);

    const orientationApi = screen.orientation as ScreenOrientation & {
      lock?: (target: string) => Promise<void>;
    };

    if (typeof orientationApi.lock === "function") {
      orientationApi.lock("landscape").catch(() => {
        // Browsers often block orientation lock without fullscreen/PWA; CSS fallback handles portrait.
      });
    }

    return () => {
      mediaQuery.removeEventListener("change", updateOrientationState);
      window.removeEventListener("orientationchange", updateOrientationState);
    };
  }, []);

  return (
    <div className={`mobile-landscape-shell${isPortrait ? " mobile-landscape-shell--portrait" : ""}`}>
      <div className="mobile-landscape-shell__content">{children}</div>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <MobileLandscapeShell>
        <EmployeeScheduler />
      </MobileLandscapeShell>
    </AuthProvider>
  );
}
