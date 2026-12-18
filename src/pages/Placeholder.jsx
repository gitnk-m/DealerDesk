import { Construction } from "lucide-react";
import { Heading, Text } from "@/components/ui/typography";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";

export default function Placeholder({ title, description }) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <Heading level={1}>{title}</Heading>
        {description && <Text tone="muted" className="mt-1">{description}</Text>}
      </div>
      <Card>
        <EmptyState icon={Construction} title="This screen is coming in a later step" />
      </Card>
    </div>
  );
}
