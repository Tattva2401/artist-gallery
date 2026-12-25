import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
export default function ClientLayout({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col">
    <a href="#content" className="skip">Skip to content</a>
    <Navbar/>
    <main id="content" className="flex-1">{children}</main>
    <Footer/>
  </div>;
}
