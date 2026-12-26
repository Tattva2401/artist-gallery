"use client";
import Link from "next/link";
import { useActionState } from "react";
import { login } from "../session";

export default function Login() {
  const [error, action, busy] = useActionState(login, "");
  return <main className="login">
    <form className="paper fields" action={action}>
      <h1>Studio access</h1>
      {process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY === "local-preview" &&
        process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("http://127.0.0.1:") &&
        <p className="metadata">Disposable local preview · Changes disappear at shutdown.</p>}
      <label>Email address<input name="email" type="email" autoComplete="username" required/></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required/></label>
      {error && <p className="issue" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      <Link href="/" className="text-link">Back to the gallery</Link>
    </form>
  </main>;
}
