// Падащо меню с търсене за специалности. Замества нативния <datalist>, който на телефон
// (особено iOS) почти не показва предложения и не може да се стилизира.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Search, ChevronDown } from "lucide-react";
import { filterSpecialties } from "@/lib/fuzzySearch";

const LIMIT = 60;

export default function SpecialtyCombobox({ id, options, value, onChange, onSelect, placeholder, ariaLabel, disabled }) {
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(0);
    const rootRef = useRef(null);
    const listRef = useRef(null);
    const listId = `${useId()}-list`;

    const matches = useMemo(() => filterSpecialties(options, value, { max: LIMIT }), [options, value]);
    const shown = matches.slice(0, LIMIT);
    const expanded = open && !disabled;

    useEffect(() => setActive(0), [value]);

    useEffect(() => {
        if (!expanded) return undefined;
        const onDown = (e) => { if (!rootRef.current?.contains(e.target)) setOpen(false); };
        document.addEventListener("pointerdown", onDown);
        return () => document.removeEventListener("pointerdown", onDown);
    }, [expanded]);

    useEffect(() => {
        if (expanded) listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView?.({ block: "nearest" });
    }, [active, expanded]);

    const choose = (name) => { setOpen(false); onSelect(name); };

    const onKeyDown = (e) => {
        if (e.key === "ArrowDown") {
            e.preventDefault();
            if (!open) { setOpen(true); return; }
            setActive((i) => Math.min(i + 1, shown.length - 1));
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((i) => Math.max(i - 1, 0));
        } else if (e.key === "Enter") {
            e.preventDefault();
            if (expanded && shown[active]) choose(shown[active]);
        } else if (e.key === "Escape") {
            setOpen(false);
        } else if (e.key === "Tab") {
            setOpen(false);
        }
    };

    // На телефон клавиатурата закрива долната половина — качваме полето най-горе.
    const onFocus = () => {
        setOpen(true);
        if (window.matchMedia?.("(max-width: 640px)").matches) {
            setTimeout(() => rootRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }), 250);
        }
    };

    return (
        <div ref={rootRef} style={{ position: "relative", maxWidth: "30rem", scrollMarginTop: "7rem", zIndex: expanded ? 40 : "auto" }}>
            <Search size={16} strokeWidth={1.5} aria-hidden="true" style={{ position: "absolute", left: "0.875rem", top: "1.5rem", transform: "translateY(-50%)", color: "var(--brand-muted)", pointerEvents: "none" }} />
            <input
                id={id}
                role="combobox"
                aria-expanded={expanded}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={expanded && shown[active] ? `${listId}-${active}` : undefined}
                aria-label={ariaLabel}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                value={value}
                disabled={disabled}
                placeholder={placeholder}
                onChange={(e) => { onChange(e.target.value); setOpen(true); }}
                onFocus={onFocus}
                onClick={() => setOpen(true)}
                onKeyDown={onKeyDown}
                style={{
                    width: "100%", height: "3rem", padding: "0 2.5rem 0 2.5rem", background: "var(--brand-input-bg)",
                    border: "1px solid var(--brand-input-border)", borderRadius: "0.75rem", color: "var(--brand-text)",
                    fontSize: "1rem", fontFamily: "inherit",
                }}
            />
            <ChevronDown size={16} strokeWidth={1.5} aria-hidden="true" style={{ position: "absolute", right: "0.875rem", top: "1.5rem", transform: `translateY(-50%) rotate(${expanded ? 180 : 0}deg)`, color: "var(--brand-muted)", pointerEvents: "none" }} />
            {expanded && (
                <div style={{ position: "absolute", left: 0, right: 0, top: "calc(100% + 4px)", background: "var(--brand-dropdown-bg)", border: "1px solid var(--brand-border)", borderRadius: "0.75rem", boxShadow: "0 16px 40px var(--brand-shadow)", overflow: "hidden" }}>
                    <ul
                        ref={listRef} id={listId} role="listbox" aria-label={ariaLabel || "Специалности"}
                        style={{ listStyle: "none", margin: 0, padding: "0.25rem", maxHeight: "min(20rem, 45vh)", overflowY: "auto", overscrollBehavior: "contain" }}
                    >
                        {shown.map((name, i) => (
                            <li
                                key={name} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                                onMouseDown={(e) => e.preventDefault()}
                                onMouseEnter={() => setActive(i)}
                                onClick={() => choose(name)}
                                style={{ display: "flex", alignItems: "center", minHeight: 44, padding: "0.5rem 0.75rem", borderRadius: "0.5rem", cursor: "pointer", fontSize: "14px", lineHeight: 1.35, color: "var(--brand-text)", background: i === active ? "var(--brand-surface-2)" : "transparent" }}
                            >
                                {name}
                            </li>
                        ))}
                    </ul>
                    {!shown.length && (
                        <p role="status" style={{ margin: 0, padding: "0.75rem 1rem", fontSize: "13px", color: "var(--brand-muted)" }}>
                            {options.length ? "Няма такава специалност. Опитай с друга дума." : "Зареждаме специалностите…"}
                        </p>
                    )}
                    {matches.length > LIMIT && (
                        <p style={{ margin: 0, padding: "0.5rem 1rem", borderTop: "1px solid var(--brand-border)", fontSize: "12px", color: "var(--brand-muted)" }}>
                            Показани са {LIMIT} от {matches.length} — продължи да пишеш.
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}
