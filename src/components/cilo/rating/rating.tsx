import * as React from "react";

import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";

type RatingChangeReason = "select" | "clear" | "reset";
type RatingFill = "range" | "single";
type PreviewChange = "add" | "remove";

interface RatingChangeDetails {
  reason: RatingChangeReason;
  event: Event | undefined;
}

interface RatingLabels {
  group: string;
  value: (value: number, max: number, word: string | undefined) => string;
  score: (value: number, max: number, word?: string) => string;
  none: string;
  clear: string;
  words: readonly string[] | undefined;
}

interface RatingItemState {
  index: number;
  fill: number;
  checked: boolean;
  highlighted: boolean;
  // Which of the item's two drawings this is: the empty shape under, or the copy clipped over it.
  copy: "empty" | "filled";
}

type RatingHeld =
  | {
      value: number | null;
      defaultValue?: never;
      onValueChange?: (
        value: number | null,
        details: RatingChangeDetails,
      ) => void;
    }
  | {
      value?: undefined;
      defaultValue?: number | null;
      onValueChange?: (
        value: number | null,
        details: RatingChangeDetails,
      ) => void;
    };

type RatingProps = Omit<
  React.ComponentProps<"span">,
  "defaultValue" | "onChange"
> &
  RatingHeld &
  VariantProps<typeof ratingItemVariants> & {
    max?: number;
    readOnly?: boolean;
    disabled?: boolean;
    required?: boolean;
    invalid?: boolean;
    name?: string;
    form?: string;
    fill?: RatingFill;
    labels?: Partial<RatingLabels>;
  };

type RatingGroupProps = Omit<
  React.ComponentProps<"span">,
  "defaultValue" | "onChange" | "dir"
>;

type RatingItemProps = Omit<
  React.ComponentProps<"span">,
  "children" | "value"
> & {
  children?: React.ReactNode | ((state: RatingItemState) => React.ReactNode);
};

type RatingValueProps = Omit<React.ComponentProps<"span">, "children"> & {
  children?: (
    shown: number | null,
    word: string | undefined,
  ) => React.ReactNode;
};

type RatingClearProps = React.ComponentProps<typeof Button>;

// The rating's state, as useRating returns it to a part of your own.
interface RatingContextValue {
  value: number | null;
  defaultValue: number | null;
  shown: number | null;
  preview: number | null;
  max: number;
  readOnly: boolean;
  disabled: boolean;
  required: boolean;
  invalid: boolean;
  name: string | undefined;
  form: string | undefined;
  fill: RatingFill;
  size: VariantProps<typeof ratingItemVariants>["size"];
  labels: RatingLabels;
  setValue: (value: number | null, details: RatingChangeDetails) => void;
}

// The parts' own wiring, kept out of useRating.
interface RatingInternals {
  setPreview: React.Dispatch<React.SetStateAction<number | null>>;
  clear: (event: Event) => void;
  reset: (event: Event) => number | null;
  // The ids of what names the group, which describe Clear; the group sets them.
  question: string | undefined;
  setQuestion: (ids: string | undefined) => void;
}

// What a group adds for its items: its invalid state and the tab stop, while focus is outside it.
interface RatingGroupState {
  invalid: boolean;
  stop: number | null;
}

// One value's place in the group, read by the item it renders.
const RatingIndexContext = React.createContext(1);
const RatingContext = React.createContext<RatingContextValue | null>(null);
const RatingInternalsContext = React.createContext<RatingInternals | null>(
  null,
);
const RatingGroupContext = React.createContext<RatingGroupState | null>(null);

// The words the component writes; Rating's labels prop replaces any of them.
const RATING_LABELS: RatingLabels = {
  group: "Rating",
  value: (value, _max, word) =>
    `${value} ${value === 1 ? "star" : "stars"}${word ? `, ${word}` : ""}`,
  score: (value, max, word) =>
    `Rated ${Math.round(value * 10) / 10} out of ${max}${word ? `, ${word}` : ""}`,
  none: "Not rated",
  clear: "Clear rating",
  words: undefined,
};

// Each misuse is reported once per page, not once per render or per rating.
let reportedMax = false;
let reportedAnswer = false;
let reportedScore = false;
let reportedMode = false;
let reportedRequired = false;
let reportedNaming = false;

// The size reaches every icon by shadcn's container rule, so an icon sized by hand keeps its size.
const ratingItemVariants = cva(
  "inline-flex shrink-0 cursor-pointer rounded-sm text-foreground transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-1 focus-visible:outline-ring motion-reduce:transition-none data-disabled:cursor-not-allowed data-disabled:opacity-50 data-readonly:cursor-default",
  {
    variants: {
      size: {
        xs: "[&_svg:not([class*='size-'])]:size-3",
        sm: "[&_svg:not([class*='size-'])]:size-4",
        default: "[&_svg:not([class*='size-'])]:size-5",
        lg: "[&_svg:not([class*='size-'])]:size-6",
      },
    },
    defaultVariants: {
      size: "default",
    },
  },
);

// An answer's star pads to a 24 px target at every size; a read-only star takes none, so its own
// padding, if a consumer gives one, holds.
const ratingTargetVariants = cva("", {
  variants: {
    size: {
      xs: "p-1.5",
      sm: "p-1",
      default: "p-0.5",
      lg: "p-0.5",
    },
  },
  defaultVariants: {
    size: "default",
  },
});

function useRating() {
  const context = React.useContext(RatingContext);
  if (!context) throw new Error("useRating must be used within a <Rating />");

  return context;
}

function useRatingInternals() {
  const internals = React.useContext(RatingInternalsContext);
  if (!internals) throw new Error("useRating must be used within a <Rating />");

  return internals;
}

// A consumer's ref and the part's own, both set: a React 19 callback ref with its cleanup.
function useComposedRef<E>(
  first: React.Ref<E> | undefined,
  second: React.Ref<E> | undefined,
): React.RefCallback<E> {
  return React.useCallback(
    (node: E | null) => {
      const cleanups = [first, second].map((ref) => {
        if (typeof ref === "function") {
          const cleanup = ref(node);

          return typeof cleanup === "function" ? cleanup : () => ref(null);
        }
        if (!ref) return undefined;
        const object = ref as React.RefObject<E | null>;
        object.current = node;

        return () => {
          object.current = null;
        };
      });

      return () => cleanups.forEach((cleanup) => cleanup?.());
    },
    [first, second],
  );
}

// A value the scale can show: a number that is not finite is no score; a read-only score is
// clamped to 0..max, and an answer that is not a whole 1..max is no answer.
function ratingValue(
  raw: number | null | undefined,
  max: number,
  readOnly: boolean,
) {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return null;
  if (readOnly) return Math.min(max, Math.max(0, raw));

  return Number.isInteger(raw) && raw >= 1 && raw <= max ? raw : null;
}

// A value's word, only for a whole value with a word that is not empty.
function wordFor(value: number | null, words: readonly string[] | undefined) {
  if (value === null || !Number.isInteger(value)) return undefined;

  return words?.[value - 1] || undefined;
}

function isInvalid(value: React.AriaAttributes["aria-invalid"]) {
  return value !== undefined && value !== false && value !== "false";
}

// The star Tab enters on: the answer, or the first star when there is none.
function tabStop(value: number | null, max: number) {
  return value !== null && value >= 1 && value <= max ? value : 1;
}

// How much of an item is drawn, and what a preview would do to it: add it to the answer or
// take it away, each drawn its own way so the answer stays in view.
function itemLook(
  index: number,
  value: number | null,
  preview: number | null,
  fill: RatingFill,
  readOnly: boolean,
): { fill: number; change?: PreviewChange } {
  if (preview === null) {
    if (value === null) return { fill: 0 };
    if (fill === "single") {
      const at = readOnly ? Math.round(value) : value;

      return { fill: index === at ? 1 : 0 };
    }

    return { fill: Math.min(1, Math.max(0, value - (index - 1))) };
  }
  if (fill === "single") {
    return {
      fill: index === preview || index === value ? 1 : 0,
      change: index === preview && preview !== value ? "add" : undefined,
    };
  }
  if (index <= preview)
    return {
      fill: 1,
      change: value === null || index > value ? "add" : undefined,
    };

  return {
    fill: 0,
    change: value !== null && index <= value ? "remove" : undefined,
  };
}

// The default icon: solid for the filled copy, an outline for the empty one, so shape tells them apart;
// the stroke keeps its CSS width at every size, so a 12 px outline stays legible.
function StarGlyph({ outline = false }: { outline?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={outline ? "none" : "currentColor"}
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        vectorEffect="non-scaling-stroke"
        d="M12 2.5l2.94 5.96 6.58.96-4.76 4.64 1.12 6.55L12 17.52l-5.88 3.09 1.12-6.55L2.48 9.42l6.58-.96z"
      />
    </svg>
  );
}

function Rating({
  className,
  children,
  ref,
  value: valueProp,
  defaultValue: defaultProp = null,
  onValueChange,
  max: maxProp = 5,
  readOnly = false,
  disabled = false,
  required = false,
  invalid: invalidProp = false,
  name,
  form,
  fill = "range",
  size,
  labels: labelsProp,
  "aria-invalid": ariaInvalid,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  "aria-describedby": ariaDescribedby,
  ...props
}: RatingProps) {
  const validMax = Number.isInteger(maxProp) && maxProp >= 1;
  const max = validMax
    ? maxProp
    : Number.isFinite(maxProp)
      ? Math.max(1, Math.floor(maxProp))
      : 5;
  // Controlled or not is decided by the first render, as Base UI's own state does.
  const [controlled] = React.useState(valueProp !== undefined);
  const [held, setHeld] = React.useState<number | null>(defaultProp);
  const [preview, setPreview] = React.useState<number | null>(null);
  const [clearAsk, setClearAsk] = React.useState(0);
  const [question, setQuestion] = React.useState<string | undefined>(undefined);
  const answeredRef = React.useRef(0);
  const rootRef = React.useRef<HTMLElement>(null);
  const composedRef = useComposedRef<HTMLElement>(ref, rootRef);
  const raw = controlled ? (valueProp ?? null) : held;
  const value = ratingValue(raw, max, readOnly);
  const defaultValue = ratingValue(defaultProp, max, readOnly);
  const invalid = invalidProp || isInvalid(ariaInvalid);

  // A preview from before the rating was locked never comes back when it is unlocked.
  const locked = readOnly || disabled;
  const [lockedBefore, setLockedBefore] = React.useState(locked);
  if (lockedBefore !== locked) {
    setLockedBefore(locked);
    setPreview(null);
  }
  const previewing = preview !== null && !locked && preview <= max;
  const shown = previewing ? preview : value;

  const misfit =
    typeof raw === "number" && Number.isFinite(raw) && raw !== value
      ? raw
      : null;
  const switched = controlled !== (valueProp !== undefined);

  React.useEffect(() => {
    if (validMax || reportedMax) return;
    reportedMax = true;
    console.error(
      `Rating: max must be a whole number of 1 or more, got ${maxProp}.`,
    );
  }, [validMax, maxProp]);

  React.useEffect(() => {
    if (misfit === null || (readOnly ? reportedScore : reportedAnswer)) return;
    if (readOnly) reportedScore = true;
    else reportedAnswer = true;
    console.error(
      readOnly
        ? `Rating: a read-only value must be a number from 0 to max, got ${misfit}.`
        : `Rating: value must be a whole number from 1 to max, or null, got ${misfit}.`,
    );
  }, [misfit, readOnly]);

  React.useEffect(() => {
    if (!switched || reportedMode) return;
    reportedMode = true;
    console.error(
      `Rating: a rating changed from ${controlled ? "controlled to uncontrolled" : "uncontrolled to controlled"}. Its first render decides: a value other than undefined makes it controlled for good, and null is its answer for none.`,
    );
  }, [switched, controlled]);

  // A composed rating's root is a plain span: a name there names nothing, its RatingGroup is the control.
  const composedNaming =
    children !== undefined &&
    children !== null &&
    (ariaLabel !== undefined || ariaLabelledby !== undefined);
  React.useEffect(() => {
    if (!composedNaming || reportedNaming) return;
    reportedNaming = true;
    console.error(
      "Rating: aria-label and aria-labelledby on a Rating with children land on its root, which names nothing; put them on RatingGroup instead.",
    );
  }, [composedNaming]);

  // The radios take the rating's name or a Base UI Field's: the hidden input tells if they have one.
  React.useEffect(() => {
    if (!required || readOnly || reportedRequired) return;
    const input = rootRef.current?.querySelector<HTMLInputElement>(
      "[role='radiogroup'] input",
    );
    if (!input || input.name) return;
    reportedRequired = true;
    console.error(
      "Rating: required needs a name for the browser to check the answer; without one, check it yourself.",
    );
  }, [required, readOnly, name]);

  const setValue = React.useCallback(
    (next: number | null, details: RatingChangeDetails) => {
      onValueChange?.(next, details);
      if (!controlled) setHeld(next);
    },
    [controlled, onValueChange],
  );

  // A form reset reads the latest render's values a task after it, so this ref follows each commit.
  const latestRef = React.useRef({ controlled, value, defaultValue, setValue });
  React.useLayoutEffect(() => {
    latestRef.current = { controlled, value, defaultValue, setValue };
  });

  // An uncontrolled rating goes back to its default, reported only when that changes it; a
  // controlled one keeps its owner's value. Either way the value now shown is returned.
  const reset = React.useCallback((event: Event) => {
    const latest = latestRef.current;
    if (latest.controlled) return latest.value;
    if (latest.value !== latest.defaultValue)
      latest.setValue(latest.defaultValue, { reason: "reset", event });

    return latest.defaultValue;
  }, []);

  // Clear asks for focus in the same update as its null, so a parent that applies the null later still gets it.
  const clear = React.useCallback(
    (event: Event) => {
      setValue(null, { reason: "clear", event });
      setClearAsk((ask) => ask + 1);
    },
    [setValue],
  );

  // Once the null commits, the first star takes focus from body, a star or Clear; focus the
  // consumer moved anywhere else, inside the rating or out, stays there.
  React.useLayoutEffect(() => {
    if (value !== null || clearAsk === answeredRef.current) return;
    answeredRef.current = clearAsk;
    const root = rootRef.current;
    if (!root) return;
    // Focus is read where the rating lives, its shadow root or its frame's document.
    const scope = root.getRootNode() as Document | ShadowRoot;
    const owner = root.ownerDocument;
    const active = scope.activeElement ?? owner.activeElement;
    const ours = active?.closest(
      "[data-slot='rating-group'], [data-slot='rating-clear']",
    );
    if (active && active !== owner.body && !(ours && root.contains(ours)))
      return;
    root.querySelector<HTMLElement>("[role='radio']")?.focus();
  }, [value, clearAsk]);

  // A clear the parent has not applied yet is dropped at the next key or press, or when its window loses focus.
  React.useEffect(() => {
    if (clearAsk === answeredRef.current) return;
    const owner = rootRef.current?.ownerDocument ?? document;
    const expire = () => {
      answeredRef.current = clearAsk;
    };
    // A press in another frame blurs this rating's window, which drops the request too.
    const view = owner.defaultView;
    owner.addEventListener("pointerdown", expire, true);
    owner.addEventListener("keydown", expire, true);
    view?.addEventListener("blur", expire);

    return () => {
      owner.removeEventListener("pointerdown", expire, true);
      owner.removeEventListener("keydown", expire, true);
      view?.removeEventListener("blur", expire);
    };
  }, [clearAsk]);

  // Per key, so a wrapper forwarding an unset label keeps the default word.
  const labels = React.useMemo<RatingLabels>(
    () => ({
      group: labelsProp?.group ?? RATING_LABELS.group,
      value: labelsProp?.value ?? RATING_LABELS.value,
      score: labelsProp?.score ?? RATING_LABELS.score,
      none: labelsProp?.none ?? RATING_LABELS.none,
      clear: labelsProp?.clear ?? RATING_LABELS.clear,
      words: labelsProp?.words ?? RATING_LABELS.words,
    }),
    [
      labelsProp?.group,
      labelsProp?.value,
      labelsProp?.score,
      labelsProp?.none,
      labelsProp?.clear,
      labelsProp?.words,
    ],
  );

  const context = React.useMemo<RatingContextValue>(
    () => ({
      value,
      defaultValue,
      shown,
      preview: previewing ? preview : null,
      max,
      readOnly,
      disabled,
      required,
      invalid,
      name,
      form,
      fill,
      size,
      labels,
      setValue,
    }),
    [
      value,
      defaultValue,
      shown,
      previewing,
      preview,
      max,
      readOnly,
      disabled,
      required,
      invalid,
      name,
      form,
      fill,
      size,
      labels,
      setValue,
    ],
  );

  const internals = React.useMemo<RatingInternals>(
    () => ({ setPreview, clear, reset, question, setQuestion }),
    [clear, reset, question],
  );

  // With no children the aria names belong to the group it renders, not to a generic root; its
  // aria-label says what is scored, so read-only the score follows it, as aria-labelledby's does.
  const shorthand = children === undefined || children === null;
  const subjectId = React.useId();
  const subject =
    shorthand && ariaLabelledby === undefined && ariaLabel ? ariaLabel : null;
  const naming = {
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledby,
    "aria-describedby": ariaDescribedby,
  };
  // Phrasing content, so a score fits in a paragraph or a label; one element in both modes, so
  // turning readOnly on or off keeps what the consumer put inside mounted.
  return (
    <RatingContext.Provider value={context}>
      <RatingInternalsContext.Provider value={internals}>
        <span
          ref={composedRef}
          data-slot="rating"
          data-readonly={readOnly || undefined}
          data-disabled={disabled || undefined}
          data-invalid={invalid || undefined}
          data-size={size ?? "default"}
          className={cn(
            "flex flex-wrap items-center gap-x-3 gap-y-1",
            className,
          )}
          {...(shorthand ? {} : naming)}
          {...props}
        >
          {shorthand ? (
            <>
              {subject !== null && (
                <span id={subjectId} hidden>
                  {subject}
                </span>
              )}
              <RatingGroup
                aria-labelledby={subject === null ? ariaLabelledby : subjectId}
                aria-describedby={ariaDescribedby}
              >
                <RatingItem />
              </RatingGroup>
            </>
          ) : (
            children
          )}
        </span>
      </RatingInternalsContext.Provider>
    </RatingContext.Provider>
  );
}

// Repeats its one child, the item template, once per value: a radio group to answer,
// or one image named by the score when the rating is read-only.
function RatingGroup({
  className,
  children,
  ref,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledby,
  "aria-invalid": ariaInvalid,
  "aria-required": ariaRequired,
  onKeyDown,
  onFocus,
  onBlur,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  ...props
}: RatingGroupProps) {
  const {
    value,
    max,
    readOnly,
    disabled,
    required,
    invalid: ratingInvalid,
    name,
    form,
    labels,
    setValue,
  } = useRating();
  const { setPreview, reset, setQuestion } = useRatingInternals();
  const groupRef = React.useRef<HTMLSpanElement>(null);
  const composedRef = useComposedRef<HTMLSpanElement>(ref, groupRef);
  const pressedRef = React.useRef(false);
  const scoreId = React.useId();
  const labelId = React.useId();
  // A Base UI Field names the radios too, so the hidden input tells whether they have a name.
  const [inputNamed, setInputNamed] = React.useState(false);
  const readName = React.useCallback((input: HTMLInputElement | null) => {
    if (input) setInputNamed(input.name !== "");
  }, []);
  const invalid =
    ariaInvalid === undefined ? ratingInvalid : isInvalid(ariaInvalid);

  // While focus is inside, Base UI's own roving stop follows it; outside, the stop is the answer.
  const [focusInside, setFocusInside] = React.useState(false);
  if (readOnly && focusInside) setFocusInside(false);
  const state = React.useMemo<RatingGroupState>(
    () => ({ invalid, stop: focusInside ? null : tabStop(value, max) }),
    [invalid, focusInside, value, max],
  );
  const items = Array.from({ length: max }, (_, i) => (
    <RatingIndexContext.Provider key={i + 1} value={i + 1}>
      {children ?? <RatingItem />}
    </RatingIndexContext.Provider>
  ));

  // A focused star taken out (a max that shrinks) sends no blur React sees, so the stop would stay
  // Base UI's: focus is read again whenever the group's children change.
  React.useEffect(() => {
    const group = groupRef.current;
    if (readOnly || !group || !focusInside) return;
    const observer = new MutationObserver(() => {
      const scope = group.getRootNode() as Document | ShadowRoot;
      if (!group.contains(scope.activeElement)) setFocusInside(false);
    });
    observer.observe(group, { childList: true, subtree: true });

    return () => observer.disconnect();
  }, [readOnly, focusInside]);

  // Clear is described by what names the group, watched on it, since a Base UI Field or Fieldset
  // names it later; an aria-label is copied into a hidden span to be pointed at.
  React.useEffect(() => {
    const group = groupRef.current;
    if (readOnly || !group) return;
    const read = () =>
      setQuestion(
        group.getAttribute("aria-labelledby") ??
          (ariaLabel ? labelId : undefined),
      );
    read();
    const observer = new MutationObserver(read);
    observer.observe(group, { attributeFilter: ["aria-labelledby"] });

    return () => {
      observer.disconnect();
      setQuestion(undefined);
    };
  }, [readOnly, ariaLabel, labelId, setQuestion]);

  // A name that arrives or leaves after mount, the rating's or a Field's, keeps the same inputs.
  React.useEffect(() => {
    const group = groupRef.current;
    if (readOnly || !group) return;
    const observer = new MutationObserver(() => {
      const input = group.querySelector("input");
      if (input) setInputNamed(input.name !== "");
    });
    observer.observe(group, { subtree: true, attributeFilter: ["name"] });

    return () => observer.disconnect();
  }, [readOnly]);

  // Base UI leaves its hidden radios to the browser's reset: a task later, once every listener
  // could cancel it, the answer is reset and the radios set to it, with no remount to drop focus.
  React.useEffect(() => {
    if (readOnly) return;
    // A reset is not composed, so a rating in a shadow root or a frame hears it on its own root.
    const root = groupRef.current?.getRootNode() ?? document;
    let resets: Event[] = [];
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onReset = (event: Event) => {
      const owner = groupRef.current?.querySelector("input")?.form;
      if (!owner || event.target !== owner) return;
      resets.push(event);
      if (resets.length > 1) return;
      timer = setTimeout(() => {
        // Of several resets in one task, any that went ahead reset the radios.
        const done = resets.find((each) => !each.defaultPrevented);
        resets = [];
        const group = groupRef.current;
        if (!done || !group?.isConnected) return;
        const next = reset(done);
        for (const input of group.querySelectorAll<HTMLInputElement>(
          "input[type='radio']",
        )) {
          input.checked = input.value === String(next);
        }
      });
    };
    root.addEventListener("reset", onReset, true);

    return () => {
      root.removeEventListener("reset", onReset, true);
      clearTimeout(timer);
    };
  }, [readOnly, reset]);

  if (readOnly) {
    const score =
      value === null
        ? labels.none
        : labels.score(value, max, wordFor(value, labels.words));

    return (
      <RatingGroupContext.Provider value={state}>
        <span
          ref={composedRef}
          data-slot="rating-group"
          role="img"
          aria-label={
            ariaLabelledby === undefined ? (ariaLabel ?? score) : undefined
          }
          aria-labelledby={
            ariaLabelledby === undefined
              ? undefined
              : `${ariaLabelledby} ${scoreId}`
          }
          onKeyDown={onKeyDown}
          onFocus={onFocus}
          onBlur={onBlur}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onPointerLeave={(event: React.PointerEvent<HTMLSpanElement>) => {
            setPreview(null);
            onPointerLeave?.(event);
          }}
          className={cn("inline-flex items-center gap-0.5", className)}
          {...props}
        >
          {items}
          {ariaLabelledby !== undefined && (
            <span id={scoreId} hidden>
              {score}
            </span>
          )}
          {name !== undefined && value !== null && (
            <input
              type="hidden"
              name={name}
              form={form}
              value={value}
              disabled={disabled}
            />
          )}
        </span>
      </RatingGroupContext.Provider>
    );
  }

  return (
    <RatingGroupContext.Provider value={state}>
      <RadioGroupPrimitive<number | null>
        ref={composedRef}
        render={<span />}
        data-slot="rating-group"
        value={value}
        onValueChange={(next, details) =>
          setValue(next, { reason: "select", event: details.event })
        }
        disabled={disabled}
        required={required && (Boolean(name) || inputNamed)}
        aria-required={ariaRequired ?? (required || undefined)}
        name={name}
        form={form}
        inputRef={readName}
        aria-label={
          ariaLabel ?? (ariaLabelledby === undefined ? labels.group : undefined)
        }
        aria-invalid={ariaInvalid ?? (invalid || undefined)}
        onKeyDown={(event: React.KeyboardEvent<HTMLSpanElement>) => {
          pressedRef.current = false;
          setPreview(null);
          onKeyDown?.(event);
        }}
        onPointerDown={(event: React.PointerEvent<HTMLSpanElement>) => {
          pressedRef.current = true;
          onPointerDown?.(event);
        }}
        onPointerUp={(event: React.PointerEvent<HTMLSpanElement>) => {
          pressedRef.current = false;
          onPointerUp?.(event);
        }}
        onPointerCancel={(event: React.PointerEvent<HTMLSpanElement>) => {
          pressedRef.current = false;
          onPointerCancel?.(event);
        }}
        onFocus={(event: React.FocusEvent<HTMLSpanElement>) => {
          // A press focuses its star before the click: only keyboard focus ends a preview.
          if (!pressedRef.current) setPreview(null);
          pressedRef.current = false;
          setFocusInside(true);
          onFocus?.(event);
        }}
        onBlur={(event: React.FocusEvent<HTMLSpanElement>) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setFocusInside(false);
          onBlur?.(event);
        }}
        onPointerLeave={(event: React.PointerEvent<HTMLSpanElement>) => {
          // A press released outside the group, or on the star that had focus, holds nothing more.
          pressedRef.current = false;
          setPreview(null);
          onPointerLeave?.(event);
        }}
        className={cn("inline-flex items-center", className)}
        {...(ariaLabelledby === undefined
          ? {}
          : { "aria-labelledby": ariaLabelledby })}
        {...props}
      >
        {items}
        {ariaLabel && ariaLabelledby === undefined && (
          <span id={labelId} hidden>
            {ariaLabel}
          </span>
        )}
      </RadioGroupPrimitive>
    </RatingGroupContext.Provider>
  );
}

// One value: a radio named by its value and word, or a span inside the read-only image.
// The icon is drawn twice, the empty shape under a copy in the item's colour, clipped to the share covered.
function RatingItem({
  className,
  children,
  style,
  tabIndex,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  onPointerEnter,
  onPointerLeave,
  ...props
}: RatingItemProps) {
  const index = React.useContext(RatingIndexContext);
  const group = React.useContext(RatingGroupContext);
  const {
    value,
    preview,
    max,
    readOnly,
    disabled,
    invalid: ratingInvalid,
    fill: fillMode,
    size,
    labels,
  } = useRating();
  const { setPreview } = useRatingInternals();
  const invalid = group?.invalid ?? ratingInvalid;
  const { fill, change } = itemLook(index, value, preview, fillMode, readOnly);
  const highlighted = change !== undefined;
  const checked = value === index;
  const custom = children !== undefined && children !== null;
  const icon = (copy: RatingItemState["copy"]) =>
    typeof children === "function" ? (
      children({ index, fill, checked, highlighted, copy })
    ) : custom ? (
      children
    ) : (
      <StarGlyph outline={copy === "empty"} />
    );
  // A star a preview takes away is the answer's own outline, bold: a custom icon's at half, as its
  // copies may be one shape. Invalid, the empty copies turn destructive, with an answer or not.
  const shape = (
    <span data-slot="rating-icon" className="relative inline-flex">
      <span
        aria-hidden="true"
        className={cn(
          "inline-flex",
          change === "remove"
            ? "[&_svg]:stroke-3"
            : "text-muted-foreground in-aria-invalid:text-destructive",
          change === "remove" && custom && "opacity-50",
          // In forced colours a custom icon's empty copy is half the text colour, 3.9:1 or more off.
          custom && "forced-colors:opacity-50",
        )}
      >
        {icon("empty")}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "absolute inset-y-0 start-0 inline-flex w-(--rating-fill) overflow-hidden [&_svg]:max-w-none [&_svg]:shrink-0",
          change === "add" && "opacity-50",
        )}
      >
        {icon("filled")}
      </span>
    </span>
  );
  const fillStyle = {
    "--rating-fill": `${fill * 100}%`,
    ...style,
  } as React.CSSProperties;
  // Base UI lets a radio's own tabIndex win over its roving one, so the stop follows the answer.
  const stop =
    tabIndex ??
    (group?.stop == null ? undefined : index === group.stop ? 0 : -1);

  if (readOnly) {
    return (
      <span
        data-slot="rating-item"
        data-size={size ?? "default"}
        data-filled={fill === 1 || undefined}
        data-partial={(fill > 0 && fill < 1) || undefined}
        data-readonly=""
        style={fillStyle}
        tabIndex={tabIndex}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        onPointerEnter={onPointerEnter}
        onPointerLeave={onPointerLeave}
        className={cn(ratingItemVariants({ size }), className)}
        {...props}
      >
        {shape}
      </span>
    );
  }

  return (
    <RadioPrimitive.Root
      data-slot="rating-item"
      data-size={size ?? "default"}
      data-filled={fill === 1 || undefined}
      data-partial={(fill > 0 && fill < 1) || undefined}
      data-highlighted={change}
      style={fillStyle}
      value={index}
      aria-label={
        ariaLabel ?? labels.value(index, max, wordFor(index, labels.words))
      }
      aria-invalid={ariaInvalid ?? (invalid || undefined)}
      onPointerEnter={(event: React.PointerEvent<HTMLSpanElement>) => {
        const locked =
          disabled || event.currentTarget.hasAttribute("data-disabled");
        if (event.pointerType === "mouse" && !locked) setPreview(index);
        onPointerEnter?.(event);
      }}
      onPointerLeave={(event: React.PointerEvent<HTMLSpanElement>) => {
        if (event.pointerType === "mouse")
          setPreview((current) => (current === index ? null : current));
        onPointerLeave?.(event);
      }}
      className={cn(
        ratingItemVariants({ size }),
        ratingTargetVariants({ size }),
        className,
      )}
      {...(stop === undefined ? {} : { tabIndex: stop })}
      {...props}
    >
      {shape}
    </RadioPrimitive.Root>
  );
}

// The shown value's word (or its number), the preview's while a mouse rests on a star; hidden
// from assistive tech, since each star's name, or the read-only image's, carries the word.
function RatingValue({
  className,
  children,
  "aria-hidden": ariaHidden,
  ...props
}: RatingValueProps) {
  const { shown, preview, labels, readOnly } = useRating();
  // A read-only score is rounded once, to a tenth, and written so: 4 reads 4.0 beside 4.3.
  const value =
    shown === null || !readOnly ? shown : Math.round(shown * 10) / 10;
  const word = wordFor(shown, labels.words);
  let text = value === null ? "" : String(value);
  if (readOnly) text = value === null ? labels.none : value.toFixed(1);

  return (
    <span
      data-slot="rating-value"
      aria-hidden={ariaHidden ?? true}
      data-preview={preview !== null || undefined}
      className={cn(
        "min-w-0 text-sm font-medium tabular-nums empty:hidden data-preview:text-muted-foreground",
        className,
      )}
      {...props}
    >
      {children ? children(value, word) : word || text}
    </span>
  );
}

// Clears the answer: natively disabled while there is none, then hands focus to the first star.
// Described by the group's question, so several on a page tell apart.
function RatingClear({
  children,
  type = "button",
  variant = "ghost",
  size = "sm",
  disabled: disabledProp,
  onClick,
  "aria-describedby": ariaDescribedby,
  ...props
}: RatingClearProps) {
  const { value, readOnly, disabled, labels } = useRating();
  const { clear, question } = useRatingInternals();
  if (readOnly) return null;

  return (
    <Button
      data-slot="rating-clear"
      type={type}
      variant={variant}
      size={size}
      disabled={disabledProp || disabled || value === null}
      aria-describedby={ariaDescribedby ?? question}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        clear(event.nativeEvent);
      }}
      {...props}
    >
      {children ?? labels.clear}
    </Button>
  );
}

export {
  Rating,
  RatingGroup,
  RatingItem,
  RatingValue,
  RatingClear,
  RATING_LABELS,
  ratingItemVariants,
  useRating,
};
export type {
  RatingProps,
  RatingGroupProps,
  RatingItemProps,
  RatingItemState,
  RatingValueProps,
  RatingClearProps,
  RatingLabels,
  RatingChangeDetails,
  RatingChangeReason,
  RatingFill,
};
