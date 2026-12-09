import Link from "next/link";
import { GoalMeter } from "@/components/binders/goal-meter";
import { getCurrentUser } from "@/lib/auth";
import { getMyGoalBinder } from "@/lib/binders/queries";
import { StartMasterSetButton } from "./start-master-set-button";

/**
 * The visitor's Master Set for this set: progress and a link to the binder if
 * they started one, otherwise a button to start it. Per visitor, so it renders
 * inside its own Suspense boundary.
 */
export async function MasterSetPanel({ setId, setPath, versions }: { setId: string; setPath: string; versions: number }) {
  const user = await getCurrentUser();
  const goal = user ? await getMyGoalBinder(setId) : null;

  if (goal) {
    return (
      <div className="w-full space-y-3 sm:w-64">
        <GoalMeter have={goal.have} need={goal.need} />
        <Link
          href={`/binders/${goal.id}`}
          className="block rounded-lg border border-border px-4 py-2.5 text-center text-sm font-medium transition-colors hover:bg-surface-2"
        >
          Open Master Set binder
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full space-y-2 sm:w-64">
      {user ? (
        <StartMasterSetButton setId={setId} returnTo={setPath} />
      ) : (
        <Link
          href={`/login?next=${encodeURIComponent(setPath)}`}
          className="block rounded-lg bg-accent px-4 py-2.5 text-center text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
        >
          Start Master Set
        </Link>
      )}
      <p className="text-xs text-muted">
        A binder with all {versions} cards and versions in grey. Add the ones you have until it&apos;s full, and earn a star.
      </p>
    </div>
  );
}
