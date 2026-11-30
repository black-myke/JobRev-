export type LegalDocument = 'terms' | 'privacy';

interface ConsentCheckboxProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

export function ConsentCheckbox({
  id,
  checked,
  onChange,
}: ConsentCheckboxProps) {
  return (
    <div className="flex items-start gap-3 py-1.5 select-none">
      <input
        id={id}
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-5 w-5 shrink-0 rounded-[3px] border border-rule bg-paper-light accent-terracotta cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
      />
      <div className="text-sm leading-relaxed text-ink">
        <label htmlFor={id} className="cursor-pointer">
          I agree to the{' '}
        </label>
        <a
          href="/terms"
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-terracotta underline underline-offset-2 hover:text-terracotta/80 rounded-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
        >
          Terms of Service
        </a>
        <label htmlFor={id} className="cursor-pointer">
          {' '}
          and{' '}
        </label>
        <a
          href="/privacy"
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-terracotta underline underline-offset-2 hover:text-terracotta/80 rounded-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
        >
          Privacy Policy
        </a>
        <label htmlFor={id} className="cursor-pointer">
          , and I understand that JobRev will collect and store my information
          as described.
        </label>
      </div>
    </div>
  );
}
