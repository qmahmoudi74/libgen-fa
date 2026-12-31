import { Suspense } from "react";
import { InlineLoader } from "@/components/Controls";
import { EntityView } from "@/components/EntityView";
import { StateCard } from "@/components/ui";
import { type EntityDetail, getEntity } from "@/lib/detail";

export const metadata = { title: "اطلاعات نسخه" };

async function EditionContent({ id }: { id: string }) {
  let detail: EntityDetail | null = null;
  let message = "خطای ناشناخته";
  try {
    detail = await getEntity("e", id);
  } catch (error) {
    message = error instanceof Error ? error.message : message;
  }
  if (!detail)
    return (
      <div className="container-page py-16">
        <StateCard kind="error" title="نسخه یافت نشد" message={message} />
      </div>
    );
  return <EntityView detail={detail} />;
}

export default async function EditionPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return (
    <Suspense
      fallback={
        <div className="container-page max-w-5xl space-y-6 py-8">
          <div
            className="card flex min-h-[300px] items-center justify-center p-8"
            role="status"
            aria-live="polite"
          >
            <InlineLoader label="در حال دریافت اطلاعات نسخه…" />
          </div>
        </div>
      }
    >
      <EditionContent id={id} />
    </Suspense>
  );
}
