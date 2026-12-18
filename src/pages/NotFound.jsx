import { Link } from "react-router-dom";
import { MapPinOff } from "lucide-react";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <Card>
      <EmptyState
        icon={MapPinOff}
        title="Page not found"
        description="The link may be old, or the page may have moved."
        action={<Button variant="outline" asChild><Link to="/">Go to the home page</Link></Button>}
      />
    </Card>
  );
}
