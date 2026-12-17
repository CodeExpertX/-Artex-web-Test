import { notFound } from "next/navigation";
import { SectionPage } from "@/components/section-page";
import { getSectionContent } from "@/lib/navigation";
import { getNvidiaProviderStatus } from "@/lib/providers/nvidia";

export default async function WorkspaceSectionPage({
  params,
}: {
  params: Promise<{ section: string }>;
}) {
  const { section } = await params;
  const content = getSectionContent(section);

  if (!content) notFound();
  const providerStatus = section === "providers" ? getNvidiaProviderStatus() : undefined;
  return <SectionPage content={content} providerStatus={providerStatus} />;
}
