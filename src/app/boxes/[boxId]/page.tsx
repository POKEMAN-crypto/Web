import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { parseBinderId } from "@/lib/binders/model";
import { getMyBox } from "@/lib/boxes/queries";
import { BoxView } from "./box-view";

type Props = PageProps<"/boxes/[boxId]">;

export const metadata: Metadata = {
  title: "Bulk box",
  robots: { index: false },
};

export default function BoxPage({ params, searchParams }: Props) {
  return (
    <div className="space-y-4">
      <nav aria-label="Breadcrumb" className="text-sm text-muted">
        <Link href="/collection" className="hover:text-foreground">
          Collection
        </Link>
      </nav>
      <Suspense fallback={<p className="text-muted">Opening the box…</p>}>
        <BoxContent params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function BoxContent({ params, searchParams }: Props) {
  const boxId = parseBinderId((await params).boxId);
  const box = boxId ? await getMyBox(boxId) : null;
  if (!box) notFound();
  return <BoxView key={box.id} box={box} find={parseBinderId((await searchParams).find)} />;
}
