import PreviewVitals from "@/components/PreviewVitals";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return <div id="top" className="exhibition flex min-h-screen flex-col">
    <a href="#content" className="skip">Skip to content</a>
    <Navbar/>
    <main id="content" className="flex-1">{children}</main>
    <Footer/>
    {process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY === "local-preview" && <PreviewVitals/>}
  </div>;
}
