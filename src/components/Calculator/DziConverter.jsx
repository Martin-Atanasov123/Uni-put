import { useState } from "react";
import { m } from "motion/react";
import { AlertCircle, Check, Copy, Zap } from "lucide-react";
import { copyText } from "@/lib/shareCard";

// ── DZI points → grade conversion ───────────────────────────────────────────
const DZI_BANDS = [
    { min: 0,     max: 29.75, label: "Слаб",        grade_min: 2.00, grade_max: 2.00, color: "var(--danger)", bg: "var(--danger-bg)", border: "color-mix(in srgb, var(--danger) 34%, transparent)" },
    { min: 30,    max: 40.5,  label: "Среден",      grade_min: 3.00, grade_max: 3.99, color: "var(--c-rust)", bg: "color-mix(in srgb, var(--c-rust) 10%, transparent)", border: "color-mix(in srgb, var(--c-rust) 32%, transparent)" },
    { min: 40.75, max: 62.25, label: "Добър",       grade_min: 4.00, grade_max: 4.99, color: "var(--warning)", bg: "var(--warning-bg)", border: "color-mix(in srgb, var(--warning) 34%, transparent)" },
    { min: 62.5,  max: 83.75, label: "Много добър", grade_min: 5.00, grade_max: 5.49, color: "var(--brand-cyan)", bg: "var(--brand-subtle)", border: "color-mix(in srgb, var(--brand-cyan) 32%, transparent)" },
    { min: 84,    max: 94.75, label: "Отличен",     grade_min: 5.50, grade_max: 5.99, color: "var(--brand-cyan)", bg: "var(--brand-subtle)", border: "color-mix(in srgb, var(--brand-cyan) 32%, transparent)" },
    { min: 95,    max: 100,   label: "Отличен 6",   grade_min: 6.00, grade_max: 6.00, color: "var(--success)", bg: "var(--success-bg)", border: "color-mix(in srgb, var(--success) 34%, transparent)" },
];

function dziToGrade(pts) {
    const p = Math.max(0, Math.min(100, pts));
    // Bug fix: DZI_BANDS имат микро-gap-ове между upper bound и следващото lower bound
    // (напр. 83.75 → 84). Стойности като 83.8, 29.8, 40.6, 62.3, 94.8 пропадаха
    // в дупките и find() връщаше undefined → fallback на "Слаб" (грешка от user).
    // Решение: проверявай долна граница на ТЕКУЩАТА и долна граница на СЛЕДВАЩАТА band.
    const band = DZI_BANDS.find((b, i) => {
        const next = DZI_BANDS[i + 1];
        return p >= b.min && (next ? p < next.min : p <= b.max);
    }) ?? DZI_BANDS[0];
    let grade;
    if (band.grade_min === band.grade_max) {
        grade = band.grade_min;
    } else {
        // Clamp t in [0, 1] за да не overflow-ва grade при точки точно на upper bound.
        const t = Math.min(1, Math.max(0, (p - band.min) / (band.max - band.min)));
        grade = band.grade_min + t * (band.grade_max - band.grade_min);
    }
    return { grade: +grade.toFixed(2), band };
}

export default function DziConverter({ visible, styles }) {
    const [dziPoints, setDziPoints] = useState("");
    const [dziError, setDziError] = useState("");
    const [copied, setCopied] = useState(false);
    const handleDziChange = (e) => {
        const val = e.target.value;
        setDziPoints(val);
        if (val === "" || val === "-") { setDziError(""); return; }
        const num = parseFloat(val);
        if (isNaN(num)) {
            setDziError("Въведи валидно число.");
        } else if (num < 0) {
            setDziError("Точките не могат да са отрицателни.");
        } else if (num > 100) {
            setDziError("Максималният брой точки е 100.");
        } else {
            setDziError("");
        }
    };

    const dziResult = dziPoints !== "" && !dziError && !isNaN(parseFloat(dziPoints))
        ? dziToGrade(parseFloat(dziPoints))
        : null;

    const copyGrade = () => {
        if (!dziResult) return;
        copyText(String(dziResult.grade));
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    if (!visible) return null;
    return (
        <m.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.22 }}
            style={{ background: styles.surface, backdropFilter: "blur(12px)", border: `1px solid ${styles.border}`, borderRadius: "1.25rem", padding: "1.5rem", marginBottom: "2rem" }}
        >
            {/* Header */}
            <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "1.25rem" }}>
                <div style={{ padding: "0.375rem", borderRadius: "0.5rem", background: "linear-gradient(135deg,rgba(23,86,217,0.12),rgba(23,86,217,0.12))", display: "inline-flex" }}>
                    <Zap size={15} style={{ color: "var(--brand-cyan)" }} />
                </div>
                <h2 style={{ fontSize: "14px", fontWeight: 800, color: "var(--brand-text)", margin: 0 }}>
                    Конвертор: точки от ДЗИ → оценка
                </h2>
            </div>

            {/* Input + Slider */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", alignItems: "center", marginBottom: "1.25rem" }}>
                <div>
                    <label style={{ fontSize: "11px", fontWeight: 700, color: "var(--brand-muted)", textTransform: "uppercase", letterSpacing: "0.1em", display: "block", marginBottom: "0.4rem" }}>
                        Точки (0 – 100)
                    </label>
                    <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.25"
                        placeholder="напр. 74.5"
                        value={dziPoints}
                        onChange={handleDziChange}
                        style={{
                            ...styles.input,
                            fontFamily: "monospace",
                            fontSize: "1.1rem",
                            fontWeight: 700,
                            borderColor: dziError ? "rgba(248,113,113,0.6)" : undefined,
                        }}
                        onFocus={e => { e.target.style.borderColor = dziError ? "rgba(248,113,113,0.6)" : "rgba(23,86,217,0.5)"; }}
                        onBlur={e => { e.target.style.borderColor = dziError ? "rgba(248,113,113,0.6)" : "var(--brand-input-border)"; }}
                    />
                    {dziError && (
                        <p style={{
                            marginTop: "0.35rem",
                            fontSize: "11px",
                            fontWeight: 600,
                            color: "#fca5a5",
                            display: "flex",
                            alignItems: "center",
                            gap: "0.3rem",
                        }}>
                            <AlertCircle size={11} /> {dziError}
                        </p>
                    )}
                </div>

                {/* Live result */}
                <div style={{
                    padding: "1rem",
                    borderRadius: "0.875rem",
                    background: dziResult ? dziResult.band.bg : "var(--brand-border)",
                    border: `2px solid ${dziResult ? dziResult.band.border : "var(--brand-border)"}`,
                    textAlign: "center",
                    transition: "all 0.3s",
                    minHeight: "3rem",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "0.2rem",
                    position: "relative",
                }}>
                    {dziResult ? (
                        <>
                            <span style={{ fontSize: "2.25rem", fontWeight: 900, lineHeight: 1, letterSpacing: "-0.04em", color: dziResult.band.color, fontFamily: "monospace" }}>
                                {dziResult.grade.toFixed(2)}
                            </span>
                            <span style={{ fontSize: "11px", fontWeight: 700, color: dziResult.band.color, textTransform: "uppercase", letterSpacing: "0.08em" }}>
                                {dziResult.band.label}
                            </span>
                            <button
                                type="button"
                                onClick={copyGrade}
                                title="Копирай оценката"
                                style={{
                                    position: "absolute", top: "0.5rem", right: "0.5rem",
                                    background: "none", border: "none", cursor: "pointer",
                                    color: dziResult.band.color, opacity: 0.6, padding: "2px",
                                    display: "flex", alignItems: "center",
                                }}
                            >
                                {copied ? <Check size={13} /> : <Copy size={13} />}
                            </button>
                        </>
                    ) : (
                        <span style={{ fontSize: "13px", color: "var(--brand-muted)", fontWeight: 600 }}>
                            Въведи точки
                        </span>
                    )}
                </div>
            </div>

            {/* Slider */}


            {/* Reference table */}
            <div style={{ borderTop: "1px solid var(--brand-border)", paddingTop: "1rem" }}>
                <p style={{ fontSize: "11px", fontWeight: 700, color: "var(--brand-muted)", textTransform: "uppercase", letterSpacing: "0.1em", marginBottom: "0.625rem" }}>
                    Скала за оценяване
                </p>
                <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                    {DZI_BANDS.map(b => {
                        const isActive = dziResult?.band.label === b.label;
                        return (
                            <div
                                key={b.label}
                                style={{
                                    display: "grid",
                                    gridTemplateColumns: "1fr 2fr 1fr",
                                    alignItems: "center",
                                    gap: "0.75rem",
                                    padding: "0.4rem 0.75rem",
                                    borderRadius: "0.5rem",
                                    background: isActive ? b.bg : "transparent",
                                    border: `1px solid ${isActive ? b.border : "transparent"}`,
                                    transition: "all 0.25s",
                                }}
                            >
                                <span style={{ fontSize: "12px", fontWeight: 700, color: b.color }}>
                                    {b.label}
                                </span>
                                <div style={{ height: "6px", borderRadius: "999px", background: "var(--brand-border)", overflow: "hidden" }}>
                                    <div style={{
                                        height: "100%",
                                        borderRadius: "999px",
                                        background: b.color,
                                        width: `${b.max}%`,
                                        opacity: isActive ? 1 : 0.35,
                                        transition: "opacity 0.25s",
                                    }} />
                                </div>
                                <span style={{ fontSize: "11px", color: "var(--brand-muted)", textAlign: "right", fontFamily: "monospace" }}>
                                    {b.min} – {b.max} т.
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>
        </m.div>
    );
}
