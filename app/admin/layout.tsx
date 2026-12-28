import "./studio.css";
export const metadata = { title: { default: "Sign in | Tattva Studio", template: "%s | Tattva Studio" }, robots: { index: false, follow: false } };
export default function AdminRoot({ children }: { children: React.ReactNode }) {
  return <div className="admin">{children}</div>;
}
