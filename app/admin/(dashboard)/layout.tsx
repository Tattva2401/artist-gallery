import Link from "next/link";
import { verifyAdmin } from "@/lib/auth";
import { logout } from "../session";
import WorkRecovery from "@/components/admin/InterruptedWork";
import AdminNav from "@/components/admin/AdminNav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const admin = await verifyAdmin();
  return <>
    <a className="skip" href="#studio-content">Skip to studio content</a>
    <header className="workspace-header">
      <div className="wrap">
        <Link className="studio-serif text-2xl" href="/admin">Tattva Studio</Link>
        <AdminNav/>
        <div className="actions"><Link href="/">View gallery ↗</Link><form data-studio-logout action={logout}><button>Sign out</button></form></div>
      </div>
    </header>
    <main className="wrap workspace" id="studio-content" tabIndex={-1}>
      <WorkRecovery key={admin.id}>{children}</WorkRecovery>
    </main>
  </>;
}
