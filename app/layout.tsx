import "./globals.css";
import AuthRedirectHandler from "../components/AuthRedirectHandler";

const PUBLIC_ENV_KEYS = [
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "NEXT_PUBLIC_SITE_URL",
  "NEXT_PUBLIC_ORCHESTRATOR_URL",
  "NEXT_PUBLIC_TELEGRAM_BOT_URL",
] as const;

const publicEnv = PUBLIC_ENV_KEYS.reduce<Record<string, string>>((acc, key) => {
  const value = process.env[key];

  if (typeof value === "string" && value.length > 0) {
    acc[key] = value;
  }

  return acc;
}, {});

const serializedEnv = JSON.stringify(publicEnv);

const envBootstrapScript = `(() => {
  try {
    const env = ${serializedEnv};
    const keys = Object.keys(env);

    if (keys.length === 0) {
      return;
    }

    const target = window;

    target.__env = target.__env ? { ...env, ...target.__env } : { ...env };
    target.env = target.env ? { ...env, ...target.env } : { ...env };
  } catch (error) {
    console.warn('[layout] Failed to initialize iframe env', error);
  }
})();`;

export const metadata = {
  title: "Vacation Tracker",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="figma-body">
        <script
          id="iframe-env-bootstrap"
          dangerouslySetInnerHTML={{ __html: envBootstrapScript }}
        />
        <AuthRedirectHandler />
        {children}
      </body>
    </html>
  );
}
