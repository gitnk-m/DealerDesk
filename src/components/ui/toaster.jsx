import { Toaster as Sonner, toast } from "sonner";

/** Mount once in the app. Show messages with toast.success("Vehicle blocked"), toast.error(…), toast(…). */
function Toaster(props) {
  return (
    <Sonner
      position="top-right"
      closeButton
      toastOptions={{
        unstyled: false,
        classNames: {
          toast: "!rounded-lg !border !border-border !bg-card !text-card-foreground !shadow-md !font-sans",
          title: "!text-sm !font-semibold",
          description: "!text-[13px] !text-muted-foreground",
          success: "[&_[data-icon]]:!text-success-foreground",
          error: "[&_[data-icon]]:!text-destructive",
          actionButton: "!bg-primary !text-primary-foreground !font-semibold",
        },
      }}
      {...props}
    />
  );
}

export { Toaster, toast };
