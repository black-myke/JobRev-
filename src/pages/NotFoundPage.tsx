interface NotFoundPageProps {
  onGoHome: () => void;
}

export function NotFoundPage({ onGoHome }: NotFoundPageProps) {
  return (
    <div className="min-h-screen bg-paper text-ink flex items-center justify-center px-5 py-12">
      <main className="w-full max-w-[440px]">
        <div className="mb-8">
          <img
            src="/assets/aistudio/jobrev_wide_app_9b656242.png"
            alt="JobRev"
            width={726}
            height={247}
            className="h-9 w-auto block"
          />
        </div>

        <header className="mb-6">
          <h1 className="font-serif text-[2rem] sm:text-[2.25rem] font-medium leading-[1.14] tracking-[-0.02em] text-ink [text-wrap:balance]">
            Page not found
          </h1>
          <div className="mt-4" aria-hidden="true">
            <div className="h-[2px] w-full bg-ink" />
            <div className="mt-[3px] h-[1px] w-full bg-rule" />
          </div>
        </header>

        <p className="text-[15px] leading-relaxed text-muted">
          We couldn&apos;t find that page. It may have moved, or the address
          might have a typo.
        </p>

        <div className="mt-6">
          <a
            href="/"
            onClick={(e) => {
              if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey) {
                e.preventDefault();
                onGoHome();
              }
            }}
            className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 bg-terracotta hover:bg-terracotta/90 text-paper-light text-sm font-medium rounded-[3px] transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            Back to Home
          </a>
        </div>
      </main>
    </div>
  );
}
