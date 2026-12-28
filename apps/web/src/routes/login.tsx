import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { authClient, useSession } from "../lib/auth-client";
import { AppLoadingScreen } from "../components/layout/AppLoadingScreen";
import { ReferenceSignInCard } from "../components/auth/ReferenceSignInCard";
import { ZineAuthStage } from "../components/auth/ZineAuthStage";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

function LoginPage() {
  const { data: session, isPending: isSessionLoading } = useSession();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const searchParams = new URLSearchParams(window.location.search);
    let desktopPort = searchParams.get("desktop_port");
    let desktopState = searchParams.get("desktop_state");

    // Persist desktop query parameters into sessionStorage in case OAuth redirects strip them
    if (desktopPort && desktopState) {
      sessionStorage.setItem("mindspace_desktop_port", desktopPort);
      sessionStorage.setItem("mindspace_desktop_state", desktopState);
    } else {
      desktopPort =
        desktopPort ||
        sessionStorage.getItem("mindspace_desktop_port") ||
        sessionStorage.getItem("saveme_desktop_port");
      desktopState =
        desktopState ||
        sessionStorage.getItem("mindspace_desktop_state") ||
        sessionStorage.getItem("saveme_desktop_state");
    }

    const urlError = searchParams.get("error");
    if (urlError) {
      setError(
        urlError === "state_mismatch"
          ? "Authentication failed due to state mismatch. Please retry signing in."
          : `Authentication error: ${urlError}`,
      );
    }

    if (session) {
      if (desktopPort && desktopState) {
        const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:4000";
        fetch(`${apiUrl}/api/auth/desktop-cookie`, { credentials: "include" })
          .then((res) => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
          })
          .then((data) => {
            if (data?.cookieValue) {
              sessionStorage.removeItem("mindspace_desktop_port");
              sessionStorage.removeItem("mindspace_desktop_state");
              sessionStorage.removeItem("saveme_desktop_port");
              sessionStorage.removeItem("saveme_desktop_state");
              const expiresQuery = data.expiresAt
                ? `&expiresAt=${encodeURIComponent(data.expiresAt)}`
                : "";
              window.location.href = `http://127.0.0.1:${desktopPort}/callback?cookieName=${encodeURIComponent(data.cookieName)}&cookieValue=${encodeURIComponent(data.cookieValue)}&state=${encodeURIComponent(desktopState)}${expiresQuery}`;
            } else {
              throw new Error("Missing cookie value in response");
            }
          })
          .catch((err) => {
            console.error("Desktop cookie exchange error:", err);
            const token = (session as any)?.session?.token;
            if (
              token &&
              typeof token === "string" &&
              token !== "undefined" &&
              token !== "null"
            ) {
              sessionStorage.removeItem("mindspace_desktop_port");
              sessionStorage.removeItem("mindspace_desktop_state");
              sessionStorage.removeItem("saveme_desktop_port");
              sessionStorage.removeItem("saveme_desktop_state");
              window.location.href = `http://127.0.0.1:${desktopPort}/callback?token=${encodeURIComponent(token)}&state=${encodeURIComponent(desktopState)}`;
            } else {
              setError(
                "Failed to transfer login session to Desktop app. Please try signing in again.",
              );
            }
          });
        return;
      }
      navigate({ to: "/" });
    }
  }, [session, navigate]);

  const handleGoogleLogin = async () => {
    try {
      setLoading(true);
      setError(null);

      if (window.mindSpaceDesktop?.isDesktop) {
        const res = await window.mindSpaceDesktop.startGoogleAuth();
        if (!res.success && res.error) {
          setError(res.error);
        }
        setLoading(false);
        return;
      }

      const searchParams = new URLSearchParams(window.location.search);
      const port =
        searchParams.get("desktop_port") ||
        sessionStorage.getItem("mindspace_desktop_port") ||
        sessionStorage.getItem("saveme_desktop_port");
      const state =
        searchParams.get("desktop_state") ||
        sessionStorage.getItem("mindspace_desktop_state") ||
        sessionStorage.getItem("saveme_desktop_state");
      const desktopQuery =
        port && state
          ? `?desktop_port=${encodeURIComponent(port)}&desktop_state=${encodeURIComponent(state)}`
          : "";

      const callbackURL = `${window.location.origin}/login${desktopQuery}`;
      const errorCallbackURL = `${window.location.origin}/login${desktopQuery}`;

      await authClient.signIn.social({
        provider: "google",
        callbackURL,
        errorCallbackURL,
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Failed to connect to Google",
      );
      setLoading(false);
    }
  };

  if (isSessionLoading) {
    return <AppLoadingScreen message="Checking login session..." />;
  }

  return (
    <ZineAuthStage>
      <ReferenceSignInCard
        error={error}
        loading={loading}
        onGoogleLogin={handleGoogleLogin}
      />
    </ZineAuthStage>
  );
}
