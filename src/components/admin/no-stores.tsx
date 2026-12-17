import { ButtonLink, Card } from "@/components/ui";
import { Icon } from "@/components/ui/icon";

/** Shown to an admin who does not own a store yet. */
export function NoStores() {
  return (
    <Card className="flex flex-col items-center gap-3 p-12 text-center">
      <Icon name="store" size={36} className="text-teal-700" />
      <h2 className="text-lg font-semibold">You have no stores yet</h2>
      <p className="max-w-md text-sm text-muted">Create a store and it appears here with its orders, products and customers. A super admin can also assign an existing store to you.</p>
      <ButtonLink href="/start" icon="plus">Create store</ButtonLink>
    </Card>
  );
}
