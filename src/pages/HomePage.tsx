import { PageHeader } from '../components/PageHeader';

interface HomePageProps {
  onOpenAdd: () => void;
}

export function HomePage({ onOpenAdd }: HomePageProps) {
  return (
    <div>
      <PageHeader title="Home" />

      <section aria-labelledby="home-greeting" className="pb-10">
        <p
          id="home-greeting"
          className="font-serif text-[1.5rem] sm:text-[1.75rem] font-normal leading-[1.32] tracking-[-0.015em] text-ink max-w-xl [text-wrap:balance]"
        >
          Good morning. Here is where things stand.
        </p>

        <div className="mt-6">
          <button
            type="button"
            onClick={onOpenAdd}
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-terracotta hover:bg-terracotta-dark text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            Add application
          </button>
        </div>
      </section>

      <section aria-labelledby="home-desk-heading" className="pt-2">
        <h2
          id="home-desk-heading"
          className="font-serif text-lg font-medium text-ink pb-3 border-b border-rule"
        >
          On your desk
        </h2>

        <div className="divide-y divide-rule border-b border-rule">
          <div className="py-4 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 sm:gap-6">
            <span className="text-[15px] text-ink">Nothing pending, nice.</span>
            <span className="text-sm text-muted">
              Upcoming interviews and follow-ups will gather here.
            </span>
          </div>

          <div className="py-4 flex items-baseline justify-between gap-6">
            <span className="text-[15px] text-ink">Active applications</span>
            <span className="text-sm text-muted tabular-nums">0</span>
          </div>
        </div>
      </section>
    </div>
  );
}
