import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
  group?: string;
}

interface Props {
  value: string;
  options: SelectOption[];
  ariaLabel: string;
  disabled?: boolean;
  align?: "left" | "right";
  minWidth?: number;
  onChange: (value: string) => void;
}

export function SelectMenu({
  value,
  options,
  ariaLabel,
  disabled = false,
  align = "right",
  minWidth = 176,
  onChange,
}: Props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!open || !rootRef.current) return;
    const update = () => {
      if (!rootRef.current) return;
      const rect = rootRef.current.getBoundingClientRect();
      if (align === "left") {
        setPos({ top: rect.bottom + 6, left: rect.left });
      } else {
        setPos({ top: rect.bottom + 6, right: window.innerWidth - rect.right });
      }
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        rootRef.current &&
        !rootRef.current.contains(target) &&
        (!popoverRef.current || !popoverRef.current.contains(target))
      ) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const current = options.find((o) => o.value === value);

  // Preserve insertion order of groups
  const groups: { name: string | null; items: SelectOption[] }[] = [];
  for (const opt of options) {
    const g = opt.group ?? null;
    let bucket = groups.find((b) => b.name === g);
    if (!bucket) {
      bucket = { name: g, items: [] };
      groups.push(bucket);
    }
    bucket.items.push(opt);
  }

  return (
    <div ref={rootRef} className="select-menu-root">
      <button
        type="button"
        className={`select-trigger ${open ? "open" : ""}`}
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        style={{ minWidth }}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="select-trigger-label">{current?.label ?? "Selecionar"}</span>
        <ChevronDown
          size={14}
          className="select-chevron"
          style={{ transform: open ? "rotate(180deg)" : "rotate(0deg)" }}
        />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <motion.div
              ref={popoverRef}
              role="listbox"
              aria-label={ariaLabel}
              className={`select-popover ${align === "left" ? "align-left" : "align-right"}`}
              style={{
                position: "fixed",
                top: pos.top,
                left: pos.left,
                right: pos.right,
                zIndex: 9999,
                transformOrigin: align === "left" ? "top left" : "top right",
                minWidth: Math.max(minWidth, 210),
              }}
              initial={{ opacity: 0, y: -4, scale: 0.97, filter: "blur(3px)" }}
              animate={{ opacity: 1, y: 0, scale: 1, filter: "blur(0px)" }}
              exit={{ opacity: 0, y: -3, scale: 0.98, filter: "blur(2px)" }}
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            >
              {groups.map((grp, gi) => (
                <div key={grp.name ?? `g-${gi}`} className="select-group">
                  {grp.name && <div className="select-group-label">{grp.name}</div>}
                  {grp.items.map((item) => {
                    const selected = item.value === value;
                    return (
                      <button
                        key={item.value}
                        type="button"
                        role="option"
                        aria-selected={selected}
                        className={`select-option ${selected ? "selected" : ""}`}
                        onClick={() => {
                          onChange(item.value);
                          setOpen(false);
                        }}
                      >
                        <span>{item.label}</span>
                        {selected && <Check size={13} className="select-check" />}
                      </button>
                    );
                  })}
                </div>
              ))}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
