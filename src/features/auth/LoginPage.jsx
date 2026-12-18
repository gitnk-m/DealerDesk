import * as React from "react";
import { Navigate, useLocation } from "react-router-dom";
import { AlertCircle, Settings2 } from "lucide-react";
import { useAuth } from "@/app/auth";
import { homePathFor } from "@/app/navigation";
import { Logo } from "@/components/Logo";
import { Card, CardContent } from "@/components/ui/card";
import { Heading, Text } from "@/components/ui/typography";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { FullPageLoading } from "@/features/auth/AccountProblem";

export default function LoginPage() {
  const auth = useAuth();
  const location = useLocation();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [errors, setErrors] = React.useState({});
  const [formError, setFormError] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  if (auth.status === "loading" && auth.session === undefined) return <FullPageLoading />;
  if (auth.session && auth.profile?.active) {
    return <Navigate to={location.state?.from || homePathFor(auth.profile.role)} replace />;
  }

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) next.email = "Enter the email address you sign in with.";
    if (!password) next.password = "Enter your password.";
    setErrors(next);
    setFormError("");
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await auth.signIn({ email, password });
    } catch (err) {
      setFormError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex flex-col items-center gap-2 text-center">
          <Logo tone="dark" className="text-3xl" />
          <Text tone="muted">Your showroom, in one place.</Text>
        </div>

        <Card>
          <CardContent className="flex flex-col gap-5 p-6">
            <Heading level={2} className="text-xl">Sign in</Heading>

            {auth.status === "unconfigured" ? (
              <div className="flex gap-3 rounded-md bg-warning p-3 text-sm text-warning-foreground">
                <Settings2 aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                <p>
                  DealerDesk isn't connected to its database yet. Copy <code>.env.example</code> to <code>.env.local</code>,
                  add the Supabase URL and key, then restart the app.
                </p>
              </div>
            ) : (
              <form onSubmit={submit} noValidate className="flex flex-col gap-4">
                {formError && (
                  <div role="alert" className="flex gap-2 rounded-md bg-destructive/10 p-3 text-sm font-medium text-destructive">
                    <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
                    {formError}
                  </div>
                )}
                <FormField label="Email" error={errors.email}>
                  <Input
                    type="email"
                    autoComplete="username"
                    inputMode="email"
                    value={email}
                    onChange={(e) => { setEmail(e.target.value); setErrors((x) => ({ ...x, email: undefined })); }}
                  />
                </FormField>
                <FormField label="Password" error={errors.password}>
                  <Input
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => { setPassword(e.target.value); setErrors((x) => ({ ...x, password: undefined })); }}
                  />
                </FormField>
                <Button type="submit" size="lg" loading={busy} className="mt-1 w-full">
                  Sign in
                </Button>
              </form>
            )}
          </CardContent>
        </Card>

        <Text variant="small" tone="muted" className="text-center">
          Forgot your password? Ask your dealership's admin to reset it.
          <br />
          By Trulle Tech
        </Text>
      </div>
    </div>
  );
}
