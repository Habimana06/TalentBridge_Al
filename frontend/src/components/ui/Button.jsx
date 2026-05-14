export default function Button({
  as: As = "button",
  variant = "primary",
  size = "md",
  className = "",
  disabled,
  children,
  ...props
}) {
  const base =
    "inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500/45 focus-visible:ring-offset-2 focus-visible:ring-offset-white disabled:cursor-not-allowed disabled:opacity-60";
  const sizes = {
    sm: "h-9 px-3 text-sm",
    md: "h-10 px-4 text-sm",
    lg: "h-11 px-5 text-base"
  };
  const variants = {
    primary:
      "bg-gradient-to-br from-[#e4bc5c] to-[#b8902a] text-[#1a1408] shadow-sm hover:brightness-[1.04] active:brightness-[0.97]",
    secondary:
      "border border-slate-300/90 bg-white text-slate-900 shadow-sm hover:bg-slate-50",
    ghost: "bg-transparent text-slate-900 hover:bg-slate-900/5",
    danger: "bg-rose-600 text-white hover:bg-rose-500 focus-visible:ring-rose-400/50"
  };

  return (
    <As
      type={As === "button" ? "button" : undefined}
      disabled={disabled}
      className={`${base} ${sizes[size] || sizes.md} ${variants[variant] || variants.primary} ${className}`}
      {...props}
    >
      {children}
    </As>
  );
}

