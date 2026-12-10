import { getCurrentUser } from "@/lib/auth";
import { getFriendStates } from "@/lib/friends/queries";
import { profileName } from "@/lib/profiles/model";
import { searchProfiles } from "@/lib/profiles/queries";
import { FriendButton } from "./friend-button";
import { PersonList, PersonRow } from "./person-row";

/** Search box for collectors; `action` is the page that shows the results. */
export function PeopleSearchForm({ action, query }: { action: string; query: string }) {
  return (
    <form action={action} role="search" className="flex max-w-xl gap-2">
      <label htmlFor="people-q" className="sr-only">
        Username or name
      </label>
      <input
        id="people-q"
        name="q"
        type="search"
        defaultValue={query}
        placeholder="Username or name, e.g. @kris"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={40}
        className="h-12 min-w-0 flex-1 rounded-lg border border-border bg-surface px-4 text-base placeholder:text-muted focus:border-focus focus:outline-none"
      />
      <button type="submit" className="h-12 rounded-lg bg-accent px-5 font-semibold text-accent-contrast transition-opacity hover:opacity-90">
        Search
      </button>
    </form>
  );
}

/** The `q` search param as a search text. */
export function parsePeopleQuery(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.slice(0, 40).trim() : "";
}

/** People matching `query`; signed-in users can add them as friends right there. */
export async function PeopleResults({ query }: { query: string }) {
  const [user, people] = await Promise.all([getCurrentUser(), searchProfiles(query)]);
  if (people.length === 0) return <p className="text-sm text-muted">No collectors match “{query}”.</p>;
  const ids = people.map((p) => p.id);
  const states = user ? await getFriendStates(user.id, ids) : null;

  return (
    <PersonList>
      {people.map((p) => (
        <PersonRow key={p.id} profile={p}>
          {user?.id === p.id ? (
            <span className="text-sm text-muted">You</span>
          ) : states ? (
            <FriendButton userId={p.id} name={profileName(p)} state={states.get(p.id) ?? "none"} />
          ) : null}
        </PersonRow>
      ))}
    </PersonList>
  );
}
