import Link from "next/link";
import { Select, buttonClass } from "@/components/ui";
import { Icon } from "@/components/ui/icon";

/** Type and store filter of the live activity page. */
export function ActivityFilter({ type, store, types, stores }: { type?: string; store?: string; types: [string, string][]; stores: [string, string][] }) {
  return (
    <form className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap">
      {([["type", "Activity", type, types], ["store", "Store", store, stores]] as const).map(([name, label, value, options]) => (
        <Select key={`${name}${value}`} name={name} aria-label={label} defaultValue={value ?? ""} className="sm:w-60">
          <option value="">{label}: all</option>
          {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
      ))}
      <button className={buttonClass("primary", "md")}><Icon name="filter" size={16} />Apply</button>
      {(type || store) && <Link href="/superadmin/activity" className={buttonClass("ghost", "md")}>Clear</Link>}
    </form>
  );
}
