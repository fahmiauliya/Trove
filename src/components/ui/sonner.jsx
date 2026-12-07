// Trove is light only, so the theme is fixed (no next-themes). Warning, error and
// loading keep Sonner's own icons. Colours are Trove's tokens: shadcn's own
// variables are not defined (see src/styles/bookmarks.css).
import { CheckIcon, InfoIcon } from "@/components/Icons"
import { Toaster as Sonner } from "sonner";

const Toaster = ({
  ...props
}) => {
  return (
    <Sonner
      theme="light"
      className="toaster group"
      icons={{
        success: <CheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
      }}
      style={
        {
          "--normal-bg": "var(--bg)",
          "--normal-text": "var(--text)",
          "--normal-border": "var(--line)",
          "--border-radius": "var(--radius-md)"
        }
      }
      {...props}
    />
  );
}

export { Toaster }
