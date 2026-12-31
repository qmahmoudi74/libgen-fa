import { Suspense } from "react";
import { InlineLoader } from "@/components/Controls";
import { EntityView } from "@/components/EntityView";
import { StateCard } from "@/components/ui";
import { type EntityDetail, getEntity } from "@/lib/detail";

export const metadata = { title: "اطلاعات رکورد" };

async function EntityContent({ type, id }: { type: string; id: string }) {
  let detail: EntityDetail | null = null;
  let message = "خطای ناشناخته";
  try {
    detail = await getEntity(type, id);
  } catch (error) {
    message = error instanceof Error ? error.message : message;
  }
  if (!detail)
    return (
      <div className="container-page py-16">
        <StateCard kind="error" title="رکورد یافت نشد" message={message} />
      </div>
    );
  return <EntityView detail={detail} />;
}

export default async function EntityPage({
  params,
}: {
  params: Promise<{ type: string; id: string }>;
}) {
  const { type, id } = await params;
  return (
    <Suspense
      fallback={
        <div className="container-page max-w-5xl space-y-6 py-8">
          <div
            className="card flex min-h-[300px] items-center justify-center p-8"
            role="status"
            aria-live="polite"
          >
            <InlineLoader label="در حال دریافت اطلاعات رکورد…" />
          </div>
        </div>
      }
    >
      <EntityContent type={type} id={id} />
    </Suspense>
  );
}
