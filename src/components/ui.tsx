"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type ReactNode,
} from "react";
import { IconClose } from "./icons";

/* Settings sub-panels are re-exported from the shared UI module so the app shell
   has a single import surface for primitives and panels alike. */
export { default as ToneStudio } from "./ToneStudio";
export { default as AppearancePanel } from "./AppearancePanel";

export function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/* ---------------------------------- text --------------------------------- */

export function SrOnly({ children }: { children: ReactNode }) {
  return <span className="sr-only">{children}</span>;
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="key">{children}</kbd>;
}

/** accessible inline explanation — works with mouse, touch and keyboard */
export function Info({ text, label }: { text: string; label?: string }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <span className="tip align-middle">
      <button
        type="button"
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        aria-label={label ?? `What does “${text.slice(0, 24)}…” mean?`}
        onClick={() => setOpen((v) => !v)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
        className={cx(
          "hit inline-flex h-5 w-5 items-center justify-center rounded-full border text-[11px] font-bold transition",
          open ? "border-amber bg-amber/20 text-amber" : "hairline text-cream-mute hover:text-cream",
        )}
      >
        ?
      </button>
      {open && (
        <span role="tooltip" id={id} className="tip-pop">
          {text}
        </span>
      )}
    </span>
  );
}

/* --------------------------------- layout -------------------------------- */

export function Panel({
  title,
  eyebrow,
  right,
  children,
  className,
  bodyClass,
  as: Tag = "section",
  hidden,
}: {
  title?: ReactNode;
  eyebrow?: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClass?: string;
  as?: "section" | "div" | "aside" | "form";
  hidden?: boolean;
}) {
  const headingId = useId();
  const Cmp = Tag as "section";
  return (
    <Cmp
      aria-labelledby={title ? headingId : undefined}
      hidden={hidden}
      className={cx("panel overflow-hidden", className)}
    >
      {(title || right) && (
        <header className="pad-head flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b hairline">
          <div className="min-w-0">
            {eyebrow && <div className="eyebrow">{eyebrow}</div>}
            {title && (
              <h2
                id={headingId}
                className="truncate text-[clamp(15px,4.2vw,16.5px)] font-semibold text-cream"
                style={{ fontVariantNumeric: "tabular-nums" }}
              >
                {title}
              </h2>
            )}
          </div>
          {right && <div className="flex shrink-0 flex-wrap items-center gap-2">{right}</div>}
        </header>
      )}
      <div className={cx("pad", bodyClass)}>{children}</div>
    </Cmp>
  );
}

/**
 * Label + control wrapper. Renders a real <label> when it wraps exactly one
 * control, otherwise a group with a visible heading (multi-control rows).
 */
export function Field({
  label,
  children,
  hint,
  error,
  className,
  as = "label",
  required,
}: {
  label?: string;
  children: ReactNode;
  hint?: string;
  error?: string;
  className?: string;
  as?: "label" | "group";
  required?: boolean;
}) {
  const hintId = useId();
  const body = (
    <>
      {label && (
        <span className="eyebrow mb-1.5 block" id={as === "group" ? `${hintId}-label` : undefined}>
          {label}
          {required && <span aria-hidden> *</span>}
        </span>
      )}
      {children}
      {hint && (
        <span id={hintId} className="mt-1.5 block text-[12px] leading-snug text-cream-mute">
          {hint}
        </span>
      )}
      {error && (
        <span role="alert" className="mt-1.5 block text-[12px] font-medium text-rust">
          {error}
        </span>
      )}
    </>
  );
  if (as === "group") {
    return (
      <div role="group" aria-labelledby={label ? `${hintId}-label` : undefined} aria-describedby={hint ? hintId : undefined} className={cx("block", className)}>
        {body}
      </div>
    );
  }
  return (
    <label className={cx("block", className)} aria-describedby={hint ? hintId : undefined}>
      {body}
    </label>
  );
}

/* -------------------------------- controls ------------------------------- */

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "ghost" | "outline" | "danger" | "soft";
  size?: "sm" | "md" | "lg";
  icon?: ReactNode;
  hideLabel?: boolean;
};

export function Btn({
  variant = "outline",
  size = "md",
  icon,
  hideLabel,
  className,
  children,
  ...rest
}: BtnProps) {
  const sizes = {
    sm: "text-[12px] px-2.5 py-1.5 gap-1.5",
    md: "text-[13.5px] px-3.5 py-2 gap-2",
    lg: "text-[15px] px-5 py-3 gap-2.5",
  };
  const variants = {
    primary:
      "bg-amber text-on-accent font-semibold hover:bg-amber-soft shadow-[0_10px_28px_-16px_rgba(230,162,68,0.9)]",
    soft: "bg-cream/12 text-cream hover:bg-cream/20",
    outline: "border hairline text-cream-dim hover:text-cream hover:border-amber/60 hover:bg-cream/5",
    ghost: "text-cream-mute hover:text-cream hover:bg-cream/10",
    danger: "border border-rust/50 text-rust hover:bg-rust/16",
  };
  return (
    <button
      {...rest}
      className={cx(
        "lift inline-flex items-center justify-center rounded-[10px] font-medium disabled:cursor-not-allowed disabled:opacity-45",
        !children && "hit",
        sizes[size],
        variants[variant],
        className,
      )}
    >
      {icon}
      {children && <span className={cx(hideLabel && "sr-only")}>{children}</span>}
    </button>
  );
}

export function Chip({
  active,
  children,
  onClick,
  color,
  className,
  title,
}: {
  active?: boolean;
  children: ReactNode;
  onClick?: () => void;
  color?: string;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      aria-pressed={active}
      style={active && color ? { borderColor: color, color, background: `${color}24` } : undefined}
      className={cx(
        "lift rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition",
        active ? "border-amber/70 bg-amber/14 text-amber" : "hairline text-cream-mute hover:border-cream/25 hover:text-cream-dim",
        className,
      )}
    >
      {children}
    </button>
  );
}

/** single-select group with roving tabindex + arrow keys (tabs, filters, ranges) */
export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
  orientation = "horizontal",
  className,
  idPrefix,
}: {
  options: { value: T; label: string; icon?: ReactNode; hint?: string }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  orientation?: "horizontal" | "vertical";
  className?: string;
  idPrefix?: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const base = idPrefix ?? label.toLowerCase().replace(/\s+/g, "-");

  const move = (from: number, dir: number) => {
    const next = (from + dir + options.length) % options.length;
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  return (
    <div
      role="group"
      aria-label={label}
      className={cx("flex gap-1.5", orientation === "vertical" && "flex-col", className)}
    >
      {options.map((o, i) => {
        const selected = o.value === value;
        return (
          <button
            key={String(o.value)}
            ref={(el) => {
              refs.current[i] = el;
            }}
            id={`${base}-tab-${i}`}
            type="button"
            aria-pressed={selected}
            tabIndex={i === idx ? 0 : -1}
            title={o.hint}
            onClick={() => onChange(o.value)}
            onKeyDown={(e) => {
              const fwd = orientation === "vertical" ? ["ArrowDown"] : ["ArrowRight"];
              const back = orientation === "vertical" ? ["ArrowUp"] : ["ArrowLeft"];
              if (fwd.includes(e.key)) {
                e.preventDefault();
                move(i, 1);
              } else if (back.includes(e.key)) {
                e.preventDefault();
                move(i, -1);
              } else if (e.key === "Home") {
                e.preventDefault();
                move(0, 0);
              } else if (e.key === "End") {
                e.preventDefault();
                move(options.length - 1, 0);
              }
            }}
            className={cx(
              "lift inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[12.5px] font-medium transition",
              selected
                ? "bg-cream/10 text-cream shadow-[inset_0_-2px_0_var(--color-amber)]"
                : "text-cream-mute hover:bg-cream/6 hover:text-cream-dim",
            )}
          >
            {o.icon}
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="lift flex w-full items-center justify-between gap-4 rounded-xl border hairline px-3.5 py-3 text-left hover:border-cream/25"
    >
      <span>
        <span className="block text-[13.5px] font-medium text-cream">{label}</span>
        {hint && <span className="mt-0.5 block text-[12px] text-cream-mute">{hint}</span>}
      </span>
      <span
        aria-hidden
        className={cx(
          "relative h-6 w-11 shrink-0 rounded-full transition-colors",
          checked ? "bg-amber" : "bg-cream/18",
        )}
      >
        <span
          className={cx(
            "absolute top-1 h-4 w-4 rounded-full bg-ink-950 transition-all",
            checked ? "left-[26px]" : "left-1",
          )}
        />
      </span>
    </button>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
  describe,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
  describe?: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const focusables = () =>
      Array.from(
        box.current?.querySelectorAll<HTMLElement>(
          'a[href],button:not([disabled]),textarea,input,select,[tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null);

    window.setTimeout(() => focusables()[0]?.focus(), 30);

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
        return;
      }
      if (e.key !== "Tab") return;
      const list = focusables();
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center overflow-y-auto bg-ink-950/85 p-0 backdrop-blur-[3px] sm:items-start sm:p-4 sm:pt-[7vh]">
      <div className="absolute inset-0" aria-hidden onClick={onClose} />
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={describe ? descId : undefined}
        className={cx(
          "panel-solid anim-sheet relative max-h-[93dvh] w-full overflow-y-auto rounded-b-none p-4 sm:anim-pop sm:max-h-none sm:rounded-[18px] sm:p-5",
          wide ? "sm:max-w-3xl" : "sm:max-w-lg",
        )}
      >
        <span
          aria-hidden
          className="mx-auto mb-3 block h-1.5 w-10 rounded-full bg-cream/25 sm:hidden"
        />
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h3 id={titleId} className="text-[21px] font-bold leading-tight">
              {title}
            </h3>
            {describe && (
              <p id={descId} className="mt-1 text-[12.5px] text-cream-mute">
                {describe}
              </p>
            )}
          </div>
          <Btn variant="ghost" size="sm" onClick={onClose} aria-label={`Close ${title}`}>
            <IconClose className="h-4.5 w-4.5" />
          </Btn>
        </div>
        {children}
      </div>
    </div>
  );
}

/* --------------------------------- data viz ------------------------------ */

export function Meter({
  value,
  color,
  track = "rgba(244,236,224,0.09)",
  height = 7,
  label,
  text,
}: {
  value: number;
  color: string;
  track?: string;
  height?: number;
  label?: string;
  text?: string;
}) {
  const pct = Math.round(Math.min(100, Math.max(0, value * 100)));
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      aria-valuetext={text ?? `${pct}%`}
      className="w-full overflow-hidden rounded-full"
      style={{ height, background: track }}
    >
      <div className="h-full rounded-full transition-all duration-700 ease-out" style={{ width: `${pct}%`, background: color }} />
    </div>
  );
}

export function Tag({ children, color, solid }: { children: ReactNode; color: string; solid?: boolean }) {
  return (
    <span
      aria-hidden={false}
      style={solid ? { background: color, color: "#140f0a" } : { background: `${color}24`, color, borderColor: `${color}66` }}
      className="mono inline-flex items-center gap-1 rounded-[6px] border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em]"
    >
      {children}
    </span>
  );
}

export function BigStat({
  label,
  value,
  unit,
  sub,
  color = "#e6a244",
  icon,
}: {
  label: string;
  value: string;
  unit?: string;
  sub?: ReactNode;
  color?: string;
  icon?: ReactNode;
}) {
  return (
    <div className="panel lift relative overflow-hidden p-4 hover:border-cream/22">
      <div className="absolute -right-6 -top-8 h-24 w-24 rounded-full blur-2xl" style={{ background: `${color}22` }} />
      <div className="relative flex items-start justify-between gap-2">
        <span className="eyebrow">{label}</span>
        <span aria-hidden style={{ color }} className="opacity-75">
          {icon}
        </span>
      </div>
      <div className="relative mt-2 flex items-baseline gap-1.5">
        <span className="mono text-[clamp(1.7rem,7.5vw,1.9rem)] font-bold leading-none tick-shadow" style={{ color }}>
          {value}
        </span>
        {unit && <span className="mono text-[12px] text-cream-mute">{unit}</span>}
      </div>
      {sub && <div className="relative mt-2 text-[12.5px] text-cream-mute">{sub}</div>}
    </div>
  );
}

export function EmptyState({
  title,
  hint,
  action,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed hairline px-6 py-10 text-center">
      <p className="text-[15px] font-medium text-cream-dim">{title}</p>
      {hint && <p className="max-w-sm text-[12.5px] text-cream-mute">{hint}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cx("skel", className)} />;
}

export function Reveal({
  children,
  delay = 0,
  className,
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            setSeen(true);
            io.disconnect();
          }
        });
      },
      { threshold: 0.04 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={cx("reveal", seen && "is-in", className)} style={{ transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}
