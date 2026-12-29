import { useId, useState, type ComponentProps } from 'react'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'

/** A password box with a Show / Hide button. */
export function PasswordField({ label, hint, ...props }: ComponentProps<'input'> & { label: string; hint?: string }) {
  const id = useId()
  const [shown, setShown] = useState(false)
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <InputGroup>
        <InputGroupInput {...props} id={id} type={shown ? 'text' : 'password'} required spellCheck={false} autoCapitalize="none" aria-describedby={hint ? id + '-hint' : undefined} />
        <InputGroupAddon align="inline-end">
          <InputGroupButton size="sm" onClick={() => setShown((s) => !s)} aria-label={shown ? 'Hide password' : 'Show password'} aria-controls={id}>{shown ? 'Hide' : 'Show'}</InputGroupButton>
        </InputGroupAddon>
      </InputGroup>
      {hint && <FieldDescription id={id + '-hint'}>{hint}</FieldDescription>}
    </Field>
  )
}
