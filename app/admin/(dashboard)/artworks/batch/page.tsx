import BatchImport from "@/components/admin/BatchImport";

export const metadata = { title: "Add several paintings" };

// Keep metadata on the server and the file queue inside the client component.
export default function BatchImportPage() {
  return <BatchImport />;
}
