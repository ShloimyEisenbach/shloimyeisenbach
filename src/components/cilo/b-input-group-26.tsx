"use client"

import * as React from "react";

import { cn } from "@/lib/cn";
import { Field, FieldLabel } from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";

const LIMIT = 120;

// Counts characters as people see them: an emoji family or an accented
// letter is one, where string length would count several.
const graphemes =
  typeof Intl !== "undefined" && "Segmenter" in Intl
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

function countCharacters(text: string) {
  if (!graphemes) return Array.from(text).length;

  return Array.from(graphemes.segment(text)).length;
}

// Going over keeps the text and says by how much; only crossing a threshold
// is announced, never each keystroke.
function CharacterCountInputGroup({
  label = "Bio",
  limit = LIMIT,
  count = countCharacters,
  value,
  onValueChange,
  actionLabel = "Post",
  actionType = "button",
  busy = false,
  className = "max-w-sm",
  ...props
}: Omit<
  React.ComponentProps<typeof InputGroupTextarea>,
  "value" | "defaultValue" | "onChange"
> & {
  label?: string;
  limit?: number;
  // How the limit counts, for a server that counts another way.
  count?: (text: string) => number;
  value?: string;
  onValueChange?: (value: string) => void;
  // null leaves the button out, for a form with its own.
  actionLabel?: string | null;
  actionType?: "button" | "submit";
  busy?: boolean;
}) {
  const [held, setHeld] = React.useState(
    "Ceramicist in Lisbon. I make stoneware for restaurants and teach wheel classes on weekends 👩‍👩‍👧",
  );
  const draft = value ?? held;
  const id = React.useId();
  const countId = React.useId();
  const left = limit - count(draft);
  const over = left < 0;
  const threshold = over
    ? `Over the ${limit}-character limit.`
    : left <= 20
      ? "20 characters left or fewer."
      : "";

  return (
    <Field data-invalid={over || undefined} className={cn("w-full", className)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupTextarea
          {...props}
          id={id}
          value={draft}
          aria-invalid={over || undefined}
          aria-describedby={countId}
          onChange={(event) => {
            setHeld(event.target.value);
            onValueChange?.(event.target.value);
          }}
        />
        <InputGroupAddon align="block-end">
          <InputGroupText id={countId} className="text-xs">
            <span className={cn(over && "text-destructive")}>
              {over
                ? `${-left} over the ${limit}-character limit`
                : `${left} of ${limit} characters left`}
            </span>
          </InputGroupText>
          {actionLabel !== null && (
            <InputGroupButton
              type={actionType}
              variant="default"
              size="sm"
              className="ms-auto"
              disabled={busy || over || !draft.trim()}
            >
              {actionLabel}
            </InputGroupButton>
          )}
        </InputGroupAddon>
      </InputGroup>
      <p role="status" className="sr-only">
        {threshold}
      </p>
    </Field>
  );
}

export { CharacterCountInputGroup };
