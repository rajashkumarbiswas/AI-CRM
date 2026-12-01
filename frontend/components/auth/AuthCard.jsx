export default function AuthCard({ title, subtitle, footer, children }) {
  return (
    <main className="grid min-h-screen place-items-center bg-canvas p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex items-center justify-center gap-2">
          <span className="grid h-10 w-10 place-items-center rounded-md bg-brand-700 text-lg font-bold text-white">
            C
          </span>
          <span className="text-xl font-semibold text-ink">CRM</span>
        </div>

        <div className="rounded-panel border border-line bg-surface p-6 shadow-panel">
          <h1 className="text-lg font-semibold text-ink">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
          <div className="mt-5">{children}</div>
        </div>

        {footer && <p className="mt-4 text-center text-sm text-muted">{footer}</p>}
      </div>
    </main>
  );
}