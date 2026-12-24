import { AddLoginDialog } from "@/features/users/AddLoginDialog";
import { useCreateAdmin } from "./queries";

/** Master creates a dealer's admin login. */
export function AddAdminDialog({ open, onOpenChange, dealer }) {
  const mutation = useCreateAdmin(dealer.id);
  return (
    <AddLoginDialog
      open={open}
      onOpenChange={onOpenChange}
      mutation={mutation}
      who="Admin"
      title="Add admin"
      description={`Creates a login for ${dealer.name}. The admin can then add the Sale, Service and Backoffice logins and set up the catalogue.`}
    />
  );
}
