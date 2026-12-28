import Link from "next/link";
export default function MissingPainting() {
  return <div className="wrap blank"><h1>This painting isn’t on display</h1><Link className="text-link" href="/#collection">Return to the gallery</Link></div>;
}
