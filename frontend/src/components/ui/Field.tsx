import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { AlertCircle, Check, ChevronDown } from "lucide-react";
import { cn } from "../../lib/cn";

interface FieldShellProps {
  label: string;
  hint?: string;
  error?: string;
  id: string;
  hideLabel?: boolean;
  className?: string;
  children: ReactNode;
}

function FieldShell({ label, hint, error, id, hideLabel, className, children }: FieldShellProps) {
  return (
    <div className={cn("field", className)}>
      <label className={cn("field__label", hideLabel && "sr-only")} htmlFor={id} id={`${id}-label`}>{label}</label>
      {children}
      {hint && !error ? <p className="field__hint" id={`${id}-hint`}>{hint}</p> : null}
      {error ? (
        <p className="field__error" id={`${id}-error`} role="alert">
          <AlertCircle size={14} aria-hidden="true" />
          {error}
        </p>
      ) : null}
    </div>
  );
}

const describedBy = (id: string, hint?: string, error?: string) =>
  error ? `${id}-error` : hint ? `${id}-hint` : undefined;

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, className, id, ...rest },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  return (
    <FieldShell label={label} hint={hint} error={error} id={fieldId}>
      <input
        ref={ref}
        id={fieldId}
        className={cn("control", className)}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, error)}
        {...rest}
      />
    </FieldShell>
  );
}

);

/* ------------------------------------------------------------------ *
 * Select: custom dropdown (rounded panel, border, hover, keyboard support)
 * ------------------------------------------------------------------ */

type SelectOption = { value: string; label: string; disabled?: boolean };

export interface SelectProps
  extends Omit<SelectHTMLAttributes<HTMLSelectElement>, "children" | "size"> {
  label: string;
  hint?: string;
  error?: string;
  options: SelectOption[];
  placeholder?: string;
  /** Visually hide the label (it stays available to screen readers). */
  hideLabel?: boolean;
  /** Smaller trigger for tables and dense rows. */
  compact?: boolean;
}

type MenuPosition = { left: number; width: number; top?: number; bottom?: number; maxHeight: number };

export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select(
  { label, hint, error, options, placeholder, className, id, value, onChange, disabled, hideLabel, compact, name },
  ref,
) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const listId = `${fieldId}-listbox`;
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<MenuPosition | null>(null);

  const setRefs = (node: HTMLButtonElement | null) => {
    triggerRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  };

  const items = useMemo<SelectOption[]>(
    () => (placeholder ? [{ value: "", label: placeholder }, ...options] : options),
    [options, placeholder],
  );
  const current = String(value ?? "");
  const selectedIndex = items.findIndex((item) => item.value === current);
  const selected = selectedIndex >= 0 ? items[selectedIndex] : undefined;
  const showingPlaceholder = Boolean(placeholder) && current === "";

  const nextEnabled = useCallback(
    (from: number, dir: 1 | -1) => {
      if (!items.length) return -1;
      let index = from;
      for (let step = 0; step < items.length; step += 1) {
        index = (index + dir + items.length) % items.length;
        if (!items[index]?.disabled) return index;
      }
      return -1;
    },
    [items],
  );

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - 12;
    const above = rect.top - 12;
    const flip = below < 200 && above > below;
    setPos({
      left: rect.left,
      width: rect.width,
      maxHeight: Math.max(120, Math.min(320, flip ? above : below)),
      ...(flip ? { bottom: window.innerHeight - rect.top + 6 } : { top: rect.bottom + 6 }),
    });
  }, []);

  const openMenu = () => {
    if (disabled) return;
    setActive(selectedIndex >= 0 && !items[selectedIndex]?.disabled ? selectedIndex : nextEnabled(-1, 1));
    setOpen(true);
  };

  const closeMenu = (restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) triggerRef.current?.focus();
  };

  const choose = (index: number) => {
    const item = items[index];
    if (!item || item.disabled) return;
    closeMenu(true);
    if (item.value === current) return;
    const target = { value: item.value, name: name ?? "" };
    onChange?.({ target, currentTarget: target } as unknown as ChangeEvent<HTMLSelectElement>);
  };

  useLayoutEffect(() => {
    if (open) place();
  }, [open, place]);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      const node = event.target as Node;
      if (triggerRef.current?.contains(node) || menuRef.current?.contains(node)) return;
      setOpen(false);
    };
    const reposition = () => place();
    document.addEventListener("mousedown", onDown);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, place]);

  useEffect(() => {
    if (!open || active < 0) return;
    menuRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [open, active]);

  const handleKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
        event.preventDefault();
        openMenu();
      }
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActive((index) => nextEnabled(index, 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActive((index) => nextEnabled(index, -1));
        break;
      case "Home":
        event.preventDefault();
        setActive(nextEnabled(-1, 1));
        break;
      case "End":
        event.preventDefault();
        setActive(nextEnabled(0, -1));
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        choose(active);
        break;
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
    }
  };

  return (
    <FieldShell
      label={label}
      hint={hint}
      error={error}
      id={fieldId}
      hideLabel={hideLabel}
      className={cn("select", compact && "select--compact")}
    >
      <button
        ref={setRefs}
        id={fieldId}
        type="button"
        role="combobox"
        name={name}
        disabled={disabled}
        className={cn("control", "select__trigger", className)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${fieldId}-opt-${active}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, error)}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleKeyDown}
      >
        <span className={cn("select__value", showingPlaceholder && "is-placeholder")}>{selected?.label ?? ""}</span>
        <ChevronDown size={16} className="select__chevron" aria-hidden="true" />
      </button>

      {open && pos
        ? createPortal(
            <div
              ref={menuRef}
              id={listId}
              role="listbox"
              aria-labelledby={`${fieldId}-label`}
              className="select__menu"
              style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
            >
              {items.map((item, index) => (
                <div
                  key={`${item.value}-${index}`}
                  id={`${fieldId}-opt-${index}`}
                  role="option"
                  data-index={index}
                  aria-selected={index === selectedIndex}
                  aria-disabled={item.disabled || undefined}
                  className={cn(
                    "select__option",
                    index === active && "is-active",
                    index === selectedIndex && "is-selected",
                    item.disabled && "is-disabled",
                  )}
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={() => !item.disabled && setActive(index)}
                  onClick={() => choose(index)}
                >
                  <span>{item.label}</span>
                  {index === selectedIndex ? <Check size={15} aria-hidden="true" /> : null}
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </FieldShell>
  );
});