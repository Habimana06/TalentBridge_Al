export default function Spinner({ size = "md" }) {
  const klass =
    size === "sm"
      ? "h-4 w-4 border-2"
      : size === "lg"
        ? "h-8 w-8 border-4"
        : "h-5 w-5 border-2";

  return <div className={`${klass} inline-block animate-spin rounded-full border-slate-300 border-t-sky-600`} />;
}

