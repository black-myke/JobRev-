import { PageHeader } from '../components/PageHeader';

export function SettingsPage() {
  return (
    <div>
      <PageHeader title="Settings" />

      <section aria-label="Journal settings" className="border-t border-rule divide-y divide-rule border-b">
        <div className="py-4 grid grid-cols-1 sm:grid-cols-[12rem_1fr] gap-1 sm:gap-6 items-baseline">
          <h2 className="font-serif text-base font-medium text-ink">Journal</h2>
          <p className="text-[15px] text-muted">
            JobRev — personal job-hunt ledger
          </p>
        </div>

        <div className="py-4 grid grid-cols-1 sm:grid-cols-[12rem_1fr] gap-1 sm:gap-6 items-baseline">
          <h2 className="font-serif text-base font-medium text-ink">
            Preferences
          </h2>
          <p className="text-[15px] text-muted max-w-prose">
            Nothing to configure just yet. Your preferences will settle in here
            when you need them.
          </p>
        </div>
      </section>
    </div>
  );
}
