import * as React from "react";

import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";

const PLANS: ChoiceCardOption[] = [
  {
    value: "plus",
    title: "Plus",
    description: "For individuals and small teams.",
  },
  { value: "pro", title: "Pro", description: "For growing businesses." },
  {
    value: "enterprise",
    title: "Enterprise",
    description: "For large teams and enterprises.",
  },
];

interface ChoiceCardOption {
  value: string;
  title: string;
  description?: string;
}

function RadioGroupChoiceCard({
  options = PLANS,
  className = "max-w-sm",
  ...props
}: React.ComponentProps<typeof RadioGroup> & {
  options?: ChoiceCardOption[];
}) {
  return (
    <RadioGroup
      defaultValue={options[0]?.value}
      className={className}
      {...props}
    >
      {options.map(({ value, title, description }) => (
        <FieldLabel key={value} htmlFor={`${value}-plan`}>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldTitle>{title}</FieldTitle>
              {description && (
                <FieldDescription>{description}</FieldDescription>
              )}
            </FieldContent>
            <RadioGroupItem value={value} id={`${value}-plan`} />
          </Field>
        </FieldLabel>
      ))}
    </RadioGroup>
  );
}

export { RadioGroupChoiceCard, type ChoiceCardOption };
