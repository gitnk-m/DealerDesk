import { LogOut, ShieldAlert, UserX, CalendarX, WifiOff } from "lucide-react";
import { useAuth } from "@/app/auth";
import { Logo } from "@/components/Logo";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

const MESSAGES = {
  no_profile: {
    icon: ShieldAlert,
    title: "This login isn't set up for DealerDesk",
    description: "Your login works, but it isn't linked to a dealership yet. Ask your admin, or DealerDesk support, to finish setting it up.",
  },
  disabled: {
    icon: UserX,
    title: "This login is disabled",
    description: "Your admin has turned off this login. Ask them if you need access again.",
  },
  suspended: {
    icon: CalendarX,
    title: "Your dealership's subscription has ended",
    description: "DealerDesk is locked until the subscription is renewed. Your data is safe. Contact DealerDesk to renew.",
  },
  error: {
    icon: WifiOff,
    title: "Can't load your account",
    description: "Check your internet connection and try again.",
  },
};

export function AccountProblem({ kind }) {
  const auth = useAuth();
  const m = MESSAGES[kind] ?? MESSAGES.error;
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background px-4">
      <Logo tone="dark" className="text-3xl" />
      <Card className="w-full max-w-md">
        <EmptyState
          icon={m.icon}
          title={m.title}
          description={m.description}
          action={
            <div className="flex gap-2">
              {kind === "error" && <Button variant="outline" onClick={() => auth.refresh()}>Try again</Button>}
              <Button variant="outline" onClick={auth.signOut}><LogOut aria-hidden="true" />Sign out</Button>
            </div>
          }
        />
      </Card>
    </div>
  );
}

export function FullPageLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <Spinner label="Loading DealerDesk" className="size-6 text-muted-foreground" />
    </div>
  );
}
