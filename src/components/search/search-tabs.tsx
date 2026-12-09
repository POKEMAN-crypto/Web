import { SegmentedLinks } from "@/components/ui/segmented-links";

/** Switch between card search and people search. */
export function SearchTabs({ active }: { active: "cards" | "people" }) {
  return (
    <SegmentedLinks
      label="Search for"
      options={[
        { label: "Cards", href: "/search", active: active === "cards" },
        { label: "People", href: "/people", active: active === "people" },
      ]}
    />
  );
}
