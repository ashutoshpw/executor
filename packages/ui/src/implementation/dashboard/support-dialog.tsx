import { useId, type ReactElement } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { GithubIcon, HelpCircleIcon } from "@hugeicons/core-free-icons";
import { buttonVariants } from "../components/button.tsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../components/dialog.tsx";
import { repositoryUrl } from "./shell.tsx";

const supportLinks = [
  { label: "Source repository", href: repositoryUrl, icon: GithubIcon, external: true },
] as const;

/** A support channel whose link the user followed. */
export type SupportLink = (typeof supportLinks)[number]["label"];

const optionClass = buttonVariants({ variant: "outline", className: "justify-start" });

/**
 * A "Get support" entry for the sidebar's resource links. The fork has no configured support
 * inbox or issue tracker, so it links only to the public source repository. `trigger` replaces
 * the sidebar entry where another element opens it. The owning product records usage.
 */
export function SupportDialog({
  onOpen,
  onLinkClick,
  trigger,
}: {
  readonly onOpen: () => void;
  readonly onLinkClick: (label: SupportLink) => void;
  readonly trigger?: ReactElement | undefined;
}) {
  const descriptionId = useId();
  return (
    <Dialog
      onOpenChange={(open) => {
        if (open) onOpen();
      }}
    >
      <DialogTrigger asChild>
        {trigger ?? (
          <button
            type="button"
            title="Get support"
            className="support-trigger cursor-pointer text-left hover:text-foreground"
          >
            <HugeiconsIcon icon={HelpCircleIcon} strokeWidth={2} size={13} aria-hidden />
            <span>Get support</span>
          </button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Get support</DialogTitle>
          <DialogDescription id={descriptionId}>
            This fork has no configured support inbox or issue tracker. Review the source repository
            for project information.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2 max-[380px]:grid-cols-1">
          {supportLinks.map(({ label, href, icon, external }) => (
            <a
              key={label}
              href={href}
              {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
              className={optionClass}
              onClick={() => onLinkClick(label)}
            >
              <HugeiconsIcon icon={icon} strokeWidth={2} aria-hidden />
              {label}
            </a>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
