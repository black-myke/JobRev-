import { PageHeader } from '../components/PageHeader';

export function ApplicationsPage() {
  return (
    <div>
      <PageHeader title="Applications" />

      <section aria-label="Applications ledger">
        <div
          aria-hidden="true"
          className="hidden sm:grid sm:grid-cols-[2fr_1.5fr_1fr_0.9fr] gap-4 pb-2.5 border-b border-rule text-xs font-medium text-muted"
        >
          <span>Role</span>
          <span>Company</span>
          <span>Stage</span>
          <span className="text-right">Updated</span>
        </div>

        <div className="py-10 border-b border-rule">
          <h2 className="font-serif text-xl font-normal text-ink">
            A fresh page.
          </h2>
          <p className="mt-2 text-[15px] leading-relaxed text-muted max-w-prose">
            No applications logged yet. Every role you add will sit here in tidy
            rows, ready to review at a glance.
          </p>
        </div>
      </section>
    </div>
  );
}
