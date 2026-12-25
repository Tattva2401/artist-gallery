import Link from "next/link";
import { verifyAdmin } from "@/lib/auth";
import { logout } from "../session";
import AdminNav from "@/components/admin/AdminNav";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await verifyAdmin();
  return <>
    <header className="workspace-header">
      <div className="wrap">
        <Link className="studio-serif text-2xl" href="/admin">Studio Admin</Link>
        <AdminNav/>
        <div className="actions"><Link href="/">View site ↗</Link><form action={logout}><button>Sign out</button></form></div>
      </div>
    </header>
    <main className="wrap workspace">{children}</main>
  </>;
}
