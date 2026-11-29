import { PageHeader } from '../components/PageHeader';

interface NewApplicationPageProps {
  onBack: () => void;
}

export function NewApplicationPage({ onBack }: NewApplicationPageProps) {
  return (
    <div>
      <div className="mb-3">
        <button
          type="button"
          onClick={onBack}
          className="-ml-2 inline-flex items-center gap-2 min-h-[44px] px-2 text-sm font-medium text-muted hover:text-ink transition-colors rounded-[3px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
        >
          <span aria-hidden="true">&larr;</span>
          <span>Back</span>
        </button>
      </div>

      <PageHeader title="New application" />
    </div>
  );
}
