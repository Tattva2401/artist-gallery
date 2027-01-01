import Welcome from "@/components/Welcome";
import "./welcome.css";
import PreviewVitals from "@/components/PreviewVitals";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return <><Welcome/><div id="top" className="exhibition flex min-h-screen flex-col">
    <a href="#content" className="skip">Skip to content</a>
    <Navbar/>
    <main id="content" tabIndex={-1} className="flex-1">{children}</main>
    <Footer/>
    {process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY === "local-preview" &&
      process.env.NEXT_PUBLIC_SUPABASE_URL?.startsWith("http://127.0.0.1:") && <PreviewVitals/>}
  </div></>;
}
