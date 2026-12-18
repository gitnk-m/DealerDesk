import { Construction } from "lucide-react";
import { useAuth } from "@/app/auth";
import { ROLE_LABELS } from "@/domain/constants";
import { Heading, Text } from "@/components/ui/typography";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function DashboardPage() {
  const { profile, dealer } = useAuth();
  const firstName = profile.fullName.split(" ")[0];
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Heading level={1}>Welcome, {firstName}</Heading>
        <Text tone="muted" className="mt-1">
          {ROLE_LABELS[profile.role]} · {dealer?.name}
        </Text>
      </div>
      <Card>
        <EmptyState
          icon={Construction}
          title="Your dashboard is coming next"
          description="Today's follow-ups, bookings that need a vehicle, pending paperwork and services due will show here."
        />
      </Card>
    </div>
  );
}
