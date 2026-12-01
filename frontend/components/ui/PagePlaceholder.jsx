export default function PagePlaceholder({ title }) {
  return (
    <section className="rounded-panel border border-line bg-surface p-8 shadow-panel">
      <h1 className="text-xl font-semibold text-ink">{title}</h1>
      <p className="mt-2 max-w-prose text-sm text-muted">
        This module hasn&apos;t been built yet. It will replace this panel in a later step.
      </p>
    </section>
  );
}