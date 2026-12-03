import { AuditReport } from "@/components/AuditReport";

export default function AuditPage({ params }: { params: { id: string } }) {
  return <AuditReport id={params.id} />;
}
