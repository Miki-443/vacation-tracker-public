export default function TestEnv() {
    return (
      <div>
        <p>URL: {process.env.NEXT_PUBLIC_SUPABASE_URL}</p>
        <p>ENV: {process.env.NEXT_PUBLIC_APP_ENV}</p>
      </div>
    )
  }
  