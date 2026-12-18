import { Building2 } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Heading, Text } from "@/components/ui/typography";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function DealersPage() {
  const { profile } = useAuth();
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Heading level={1}>Dealers</Heading>
        <Text tone="muted" className="mt-1">Signed in as {profile.fullName} · DealerDesk Master</Text>
      </div>
      <Card>
        <EmptyState
          icon={Building2}
          title="Dealer management is coming next"
          description="Add dealers, set their subscription dates and executive limit, and create each dealer's first admin."
        />
      </Card>
    </div>
  );
}
