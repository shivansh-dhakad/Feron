export function LoadingIndicator({ label = "Loading" }: { label?: string }) {
  return (
    <span className="loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
