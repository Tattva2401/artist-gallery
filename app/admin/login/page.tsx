"use client";
import Link from "next/link";
import { useActionState } from "react";
import { login } from "../session";

export default function Login() {
  const [error, action, busy] = useActionState(login, "");
  return <main className="login">
    <form className="paper fields" action={action}>
      <h1>Welcome to your studio</h1>
      <p className="metadata">Sign in to add paintings, manage the gallery and read enquiries.</p>
      {process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY === "local-preview" &&
        process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("http://127.0.0.1:") &&
        <p className="metadata">Disposable local preview · Changes disappear at shutdown.</p>}
      <label>Email address<input name="email" type="email" autoComplete="username" required/></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required/></label>
      {error && <p className="issue" role="alert">{error}</p>}
      <button className="primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
      <details className="studio-details">
        <summary>Forgot your password?</summary>
        <p>Contact the studio administrator through your usual private channel to verify your account and request a reset.
          Never share your password or forward a reset link. If a link has expired, ask for a new one.</p>
        <p>After the reset, return here and sign in with your new password.</p>
      </details>
      <Link href="/" className="text-link">Back to the gallery</Link>
    </form>
  </main>;
}
