import { notFound } from "next/navigation";
import { NAV_ITEMS } from "@/lib/navigation";
import PagePlaceholder from "@/components/ui/PagePlaceholder";

export function generateStaticParams() {
  return NAV_ITEMS.map((item) => ({ section: item.slug }));
}

export default async function SectionPage({ params }) {
  const { section } = await params;
  const item = NAV_ITEMS.find((nav) => nav.slug === section);
  if (!item) notFound();

  return <PagePlaceholder title={item.label} />;
}