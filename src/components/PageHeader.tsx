interface PageHeaderProps {
  title: string;
}

export function PageHeader({ title }: PageHeaderProps) {
  return (
    <header className="mb-8">
      <h1 className="font-serif text-[2rem] sm:text-[2.375rem] font-medium leading-[1.12] tracking-[-0.02em] text-ink [text-wrap:balance]">
        {title}
      </h1>
      <div className="mt-4" aria-hidden="true">
        <div className="h-[2px] w-full bg-ink" />
        <div className="mt-[3px] h-[1px] w-full bg-rule" />
      </div>
    </header>
  );
}
