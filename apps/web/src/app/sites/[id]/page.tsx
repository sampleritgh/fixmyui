import { SiteReport } from "@/components/SiteReport";

export default function SitePage({ params }: { params: { id: string } }) {
  return <SiteReport id={params.id} />;
}
