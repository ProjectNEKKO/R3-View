export function CockpitBackground({ className = "" }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 -z-10 ${className}`}
      style={{
        backgroundImage: "radial-gradient(#d5d2c8 1px, transparent 1px)",
        backgroundSize: "24px 24px",
        opacity: 0.45,
      }}
    />
  );
}
