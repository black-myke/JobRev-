import type { ReactNode } from 'react';
import type { LegalDocument } from '../components/ConsentCheckbox';

interface LegalPageProps {
  document: LegalDocument;
  onBack: () => void;
}

interface LegalTableColumn {
  header: string;
  widthClass?: string;
}

interface LegalTableProps {
  columns: readonly [LegalTableColumn, LegalTableColumn, LegalTableColumn];
  rows: ReadonlyArray<readonly [string, string, string]>;
}

function SupportEmailLink() {
  return (
    <a
      href="mailto:jobrev.support@gmail.com"
      className="text-terracotta hover:text-terracotta/80 underline underline-offset-2 rounded-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
    >
      jobrev.support@gmail.com
    </a>
  );
}

function LegalSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="py-7 space-y-3.5">
      <h2 className="font-serif text-xl sm:text-[1.375rem] font-medium leading-snug text-ink">
        {title}
      </h2>
      <div className="space-y-3 text-[15px] leading-[1.68] text-ink">
        {children}
      </div>
    </section>
  );
}

function LegalTable({ columns, rows }: LegalTableProps) {
  return (
    <div className="my-4 border-t border-b border-rule">
      <table className="block sm:table w-full border-collapse text-left text-sm leading-relaxed">
        <thead className="hidden sm:table-header-group">
          <tr className="border-b border-ink/80">
            {columns.map((col) => (
              <th
                key={col.header}
                scope="col"
                className={`py-2.5 pr-4 last:pr-0 text-xs font-medium text-muted align-top ${col.widthClass ?? ''}`}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="block sm:table-row-group divide-y divide-rule">
          {rows.map((row) => (
            <tr
              key={row[0]}
              className="block sm:table-row py-3.5 sm:py-0 space-y-2 sm:space-y-0"
            >
              {row.map((cell, colIndex) => (
                <td
                  key={columns[colIndex].header}
                  className={`block sm:table-cell sm:py-3 sm:pr-4 sm:last:pr-0 align-top text-ink break-words ${
                    colIndex === 0 ? 'font-medium' : 'font-normal'
                  }`}
                >
                  <span className="block sm:hidden text-[11px] font-medium uppercase tracking-[0.07em] text-muted mb-0.5">
                    {columns[colIndex].header}
                  </span>
                  <span>{cell}</span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const DATA_COLLECTED_ROWS: ReadonlyArray<readonly [string, string, string]> = [
  [
    'Account details',
    'Your email address, how you signed in (email or Google), and your first name if your Google account shares it or if you type it in',
    'You, or your Google account',
  ],
  [
    'Password',
    'Handled by our login provider. We never see it in readable form.',
    'You',
  ],
  [
    'Consent record',
    'The date, time, and version of the terms you agreed to',
    'Created when you agree',
  ],
  [
    'Activity date',
    'The last date you used JobRev (used for the 14-day automatic sign-out)',
    'Created when you use the app',
  ],
  [
    'Your applications',
    'The job description you paste, company, job title, location, salary, years of experience, key skills, job type, application link, deadline',
    'You, and the AI reading your job description',
  ],
  [
    'Application tracking',
    'Whether you applied, the platform you applied through, the date applied, status, and a dated history of status changes',
    'You, and the app',
  ],
  ['Your notes', 'Contact person names, notes you write', 'You'],
  [
    'Saved links',
    'The title, link, and optional note you save in Toolkit',
    'You',
  ],
  [
    'Feedback',
    'Your star rating, your optional message, and the date. We do not attach your email, name, or account to it.',
    'You',
  ],
  [
    'Settings stored on your device',
    'A sign-in marker, and which reminders you dismissed',
    'Your browser',
  ],
];

const PROVIDERS_ROWS: ReadonlyArray<readonly [string, string, string]> = [
  [
    'Google (Firebase Authentication and Google Sign-In)',
    'Login, password reset',
    'Email, first name, sign-in method, login records',
  ],
  [
    'Google (Cloud Firestore)',
    'Stores your account and applications',
    'All the content you save',
  ],
  [
    'Google (Gemini API)',
    'Reads pasted job descriptions on request',
    'The job description text you send',
  ],
  [
    'Vercel',
    'Serves the app and runs the extraction step',
    'Requests to the app, including the job description text while it is being processed',
  ],
];

function TermsOfServiceContent() {
  return (
    <div className="divide-y divide-rule border-b border-rule">
      <LegalSection title="1. About JobRev">
        <p>
          JobRev is a web app that helps you keep track of the jobs you save and
          apply for. It is run by Bolajoko Opeoluwa Michael (&apos;JobRev&apos;,
          &apos;we&apos;, &apos;us&apos;, &apos;our&apos;). You can reach us at{' '}
          <SupportEmailLink />.
        </p>
      </LegalSection>

      <LegalSection title="2. Agreeing to these terms">
        <p>
          When you tick the box and create your account, you agree to these
          Terms of Service and to our Privacy Policy. If you do not agree,
          please do not use JobRev.
        </p>
      </LegalSection>

      <LegalSection title="3. Who can use JobRev">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            You must be <strong className="font-semibold">18 or older</strong>.
          </li>
          <li>
            You must give a real email address that you can access, or sign in
            with your own Google account.
          </li>
          <li>JobRev is for your own personal job tracking.</li>
        </ul>
      </LegalSection>

      <LegalSection title="4. Your account">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            Keep your password safe. You are responsible for what happens in
            your account.
          </li>
          <li>
            Tell us at <SupportEmailLink /> if you think someone else has got
            into your account.
          </li>
          <li>
            If you tick &apos;Keep me signed in&apos;, you stay signed in on
            that device until you log out or you have not used JobRev for 14
            days. Do not use this option on a shared or public computer.
          </li>
          <li>One person per account.</li>
        </ul>
      </LegalSection>

      <LegalSection title="5. How you may use JobRev">
        <p>You agree not to:</p>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            break the law, or save content that is illegal or that harms others;
          </li>
          <li>
            try to break into JobRev, other people&apos;s accounts, or our
            systems, or test our security without our written permission;
          </li>
          <li>
            overload JobRev, or use bots, scripts, or scraping to create
            accounts or run the AI extraction in bulk;
          </li>
          <li>
            use JobRev to collect or sell other people&apos;s personal
            information;
          </li>
          <li>pretend to be someone else.</li>
        </ul>
        <p>
          We may limit how often you can use the AI extraction. The limit is
          currently 30 extractions a day.
        </p>
      </LegalSection>

      <LegalSection title="6. Your content">
        <p>
          &apos;Your content&apos; means what you save in JobRev: job
          descriptions you paste, notes, saved links, company names, dates, and
          the other details you enter.
        </p>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong className="font-semibold">You own your content.</strong> We
            do not claim ownership of it.
          </li>
          <li>
            You give us permission to store it and process it only to run JobRev
            for you. That includes sending the text of a job description to an
            AI service to read out the details (see section 7).
          </li>
          <li>
            Only paste text you are allowed to save. A job posting may include a
            recruiter&apos;s name or contact details. That is fine as part of
            the posting, but do not add other people&apos;s private information.
          </li>
          <li>We do not sell your content or use it for advertising.</li>
          <li>
            If you send feedback, you allow us to use it to improve JobRev. Do
            not put personal information in it.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="7. AI extraction">
        <p>
          JobRev uses an AI service to read a job description you paste and
          suggest details such as company, job title, salary, location, and
          deadline.
        </p>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong className="font-semibold">
              The AI can be wrong or incomplete.
            </strong>{' '}
            It may miss a detail, misread a date, or leave a field empty.
          </li>
          <li>
            Always check the details against the original job posting before you
            rely on them.
          </li>
          <li>
            We are not responsible for decisions you make, or deadlines you
            miss, because of an AI suggestion.
          </li>
          <li>
            Only the text of the job description is sent to the AI service. Your
            email and account details are not.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="8. Statuses and reminders">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            Reminders in JobRev appear inside the app only. We do not send email
            or push reminders.
          </li>
          <li>
            JobRev moves an application to &apos;No response&apos; automatically
            after three weeks of silence. This is a convenience, not a message
            from the employer.
          </li>
          <li>
            Reminders and dashboard figures may be late, wrong, or missing. Do
            not rely on JobRev as your only way of tracking deadlines or
            interviews.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="9. Jobs, employers, and scams">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            JobRev is not a job board, recruiter, or employer. We do not
            guarantee interviews, offers, or any result from your applications.
          </li>
          <li>
            We do not check or endorse the job postings you save, or the
            employers behind them.
          </li>
          <li>
            Be careful with job scams. A real employer does not ask you to pay
            to get a job. Never share your bank details or ID numbers because of
            a job posting.
          </li>
          <li>
            Links you save open other websites. We do not control or check those
            websites and are not responsible for what is on them.
          </li>
          <li>
            The scam tips in Toolkit are general advice. They do not catch every
            scam, and you must still check any employer yourself.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="10. Availability and changes">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            JobRev is provided free of charge. (If we ever introduce charges, we
            will tell you first and you will not be charged without agreeing.)
          </li>
          <li>
            We work to keep JobRev running, but it may be unavailable at times,
            and we may change or stop features.
          </li>
          <li>We may add limits to protect the service and its users.</li>
        </ul>
      </LegalSection>

      <LegalSection title="11. Your data controls">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            In Settings, you can <strong className="font-semibold">export</strong>{' '}
            all your applications and saved links as a spreadsheet file, and{' '}
            <strong className="font-semibold">delete your account</strong> at
            any time.
          </li>
          <li>
            Deleting your account permanently removes your login and everything
            you saved. This cannot be undone. See the Privacy Policy for details
            on backups.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="12. Ending your use of JobRev">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            You can stop using JobRev at any time by deleting your account.
          </li>
          <li>
            We may suspend or close an account if you break these terms, if it
            is needed to protect the service or other people, or if the law
            requires. Where we close an account for reasons other than your
            breach, we will try to give notice and let you export your data
            first.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="13. No promises about the service">
        <p>
          To the fullest extent the law allows, JobRev is provided &apos;as
          is&apos; and &apos;as available&apos;. We do not promise that it will
          be error-free, uninterrupted, or suitable for your needs.
        </p>
      </LegalSection>

      <LegalSection title="14. Limit of our responsibility">
        <p>To the fullest extent the law allows:</p>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            we are not responsible for lost job opportunities, missed deadlines,
            lost income, or indirect or consequential losses;
          </li>
          <li>
            we are not responsible for loss of data caused by events outside our
            reasonable control, or because you deleted it or shared your login.
          </li>
        </ul>
        <p>
          Nothing in these terms removes any right or responsibility that the
          law does not allow to be removed.
        </p>
      </LegalSection>

      <LegalSection title="15. Changes to these terms">
        <ul className="list-disc pl-5 space-y-2">
          <li>
            We may update these terms. Each version has a version number and an
            effective date.
          </li>
          <li>
            For a meaningful change, we will tell you in the app and ask you to
            agree again before you carry on using JobRev.
          </li>
          <li>
            If you do not agree to a new version, you can export your data and
            delete your account.
          </li>
        </ul>
      </LegalSection>

      <LegalSection title="16. Governing law and disputes">
        <p>
          These terms are governed by the laws of the Federal Republic of
          Nigeria. If we cannot settle a problem by talking, the courts of Lagos
          State have jurisdiction. Please contact us first at{' '}
          <SupportEmailLink />, so we can try to fix it.
        </p>
      </LegalSection>

      <LegalSection title="17. Contact">
        <p>
          Bolajoko Opeoluwa Michael, <SupportEmailLink />.
        </p>
      </LegalSection>
    </div>
  );
}

function PrivacyPolicyContent() {
  return (
    <div>
      <p className="pb-7 text-[15px] leading-[1.68] text-ink">
        This policy explains what JobRev collects, why, who handles it, how long
        we keep it, and what control you have. It is written in plain language
        on purpose.
      </p>

      <div className="border-t border-b border-rule divide-y divide-rule">
        <LegalSection title="1. Who is responsible for your data">
          <p>
            The person responsible for your personal data (the &apos;data
            controller&apos;) is Bolajoko Opeoluwa Michael, who runs JobRev.
            Contact us about privacy at <SupportEmailLink />.
          </p>
        </LegalSection>

        <LegalSection title="2. What JobRev collects">
          <LegalTable
            columns={[
              { header: 'What', widthClass: 'w-[24%]' },
              { header: 'Examples', widthClass: 'w-[46%]' },
              { header: 'Where it comes from', widthClass: 'w-[30%]' },
            ]}
            rows={DATA_COLLECTED_ROWS}
          />
          <p>
            Job descriptions may include a recruiter&apos;s name or contact
            details. They are stored only as part of the text you saved.
          </p>
          <p>
            We do <strong className="font-semibold">not</strong> collect your
            phone number, address, ID numbers, bank details, CV, or location.
          </p>
        </LegalSection>

        <LegalSection title="3. Why we use your data, and our legal basis">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong className="font-semibold">To run JobRev for you:</strong>{' '}
              create your account, keep you signed in, save your applications,
              show your dashboard and reminders, and let you export or delete
              your data. This is needed to provide the service you asked for.
            </li>
            <li>
              <strong className="font-semibold">
                To read job descriptions with AI:
              </strong>{' '}
              only when you tap Extract details. See section 4.
            </li>
            <li>
              <strong className="font-semibold">To keep JobRev secure:</strong>{' '}
              to protect accounts and prevent abuse, including the daily limit
              on AI extractions.
            </li>
            <li>
              <strong className="font-semibold">
                To show that you agreed:
              </strong>{' '}
              we keep the consent record so we can prove what you agreed to and
              when.
            </li>
            <li>
              <strong className="font-semibold">To improve JobRev:</strong> we
              read the feedback you choose to send in Toolkit.
            </li>
          </ul>
          <p>
            Where we rely on your{' '}
            <strong className="font-semibold">consent</strong>, you give it by
            ticking the box when you sign up. You can withdraw it at any time by
            deleting your account.
          </p>
        </LegalSection>

        <LegalSection title="4. AI extraction">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              When you tap{' '}
              <strong className="font-semibold">Extract details</strong>, the
              text of the job description you pasted is sent to an AI service
              (Google&apos;s Gemini) so it can suggest the company, title,
              salary, and other details.
            </li>
            <li>
              <strong className="font-semibold">Only that text is sent.</strong>{' '}
              Your email, name, and account details are not sent.
            </li>
            <li>
              The AI only suggests details. It does not make decisions about
              you.
            </li>
            <li>
              Our AI provider may use the text to improve its products. Do not
              paste anything you are not comfortable with.
            </li>
            <li>
              Our server checks that you are signed in before it sends anything,
              and we do not keep a log of the text you send.
            </li>
          </ul>
        </LegalSection>

        <LegalSection title="5. Who handles your data for us">
          <p>
            We use these providers to run JobRev. They handle data only to
            provide their service to us.
          </p>
          <LegalTable
            columns={[
              { header: 'Provider', widthClass: 'w-[30%]' },
              { header: 'What it does for JobRev', widthClass: 'w-[34%]' },
              { header: 'Your data it handles', widthClass: 'w-[36%]' },
            ]}
            rows={PROVIDERS_ROWS}
          />
          <p>
            We may also share data if the law requires us to, or to protect
            people from harm.
          </p>
        </LegalSection>

        <LegalSection title="6. Where your data is stored">
          <p>
            Your data is stored with our providers. Some providers may process
            data in other countries, including outside Nigeria. When data leaves
            Nigeria, we make sure it is protected, including through our
            agreements with providers.
          </p>
        </LegalSection>

        <LegalSection title="7. How long we keep your data">
          <ul className="list-disc pl-5 space-y-2">
            <li>
              We keep your account and applications{' '}
              <strong className="font-semibold">
                for as long as your account exists.
              </strong>
            </li>
            <li>
              We do <strong className="font-semibold">not</strong> automatically
              delete inactive accounts. You can delete yours at any time.
            </li>
            <li>
              When you delete your account, your login, your account record, and
              every application, note, job description, and saved link are
              removed from our active systems. Our database provider may keep
              backup copies for a short time afterwards.
            </li>
            <li>
              Information stored in your own browser (the sign-in marker and
              dismissed reminders) is cleared when you delete your account or
              clear your browser data.
            </li>
            <li>
              Feedback you send is not linked to your account, so we cannot find
              it again and it is not deleted when you delete your account. It
              holds no personal details unless you write them in your message,
              so please do not.
            </li>
            <li>
              We may keep limited information if the law requires it, for
              example to deal with a legal claim.
            </li>
          </ul>
        </LegalSection>

        <LegalSection title="8. Security">
          <p>
            We protect your data with encrypted connections, sign-in checks, and
            database rules so each person can read and write only their own
            records. No system is perfectly secure. Keep your password safe, and
            log out on shared computers.
          </p>
          <p>
            If a breach is likely to put your rights at risk, we will report it
            to the Nigeria Data Protection Commission within 72 hours of
            becoming aware of it, and tell you without undue delay if the risk
            to you is high.
          </p>
        </LegalSection>

        <LegalSection title="9. Your rights">
          <p>You have the right to:</p>
          <ul className="list-disc pl-5 space-y-2">
            <li>
              <strong className="font-semibold">Access</strong> your data: see
              it in the app, or export it as a spreadsheet from Settings.
            </li>
            <li>
              <strong className="font-semibold">Correct</strong> it: edit any
              application at any time.
            </li>
            <li>
              <strong className="font-semibold">Delete</strong> it: use Delete
              my account in Settings.
            </li>
            <li>
              <strong className="font-semibold">Take it with you:</strong>{' '}
              Export my data gives you a spreadsheet file with your applications
              and your saved links.
            </li>
            <li>
              <strong className="font-semibold">Withdraw your consent</strong>,
              or object to how we use your data: contact us, or delete your
              account.
            </li>
            <li>
              <strong className="font-semibold">
                Ask for a human to look again
              </strong>{' '}
              at anything that matters. We make no automated decisions about
              you.
            </li>
            <li>
              <strong className="font-semibold">Complain</strong> to the Nigeria
              Data Protection Commission if you think we have mishandled your
              data.
            </li>
          </ul>
          <p>
            To use a right that is not already in the app, write to{' '}
            <SupportEmailLink />. We will answer within 14 days.
          </p>
        </LegalSection>

        <LegalSection title="10. Children">
          <p>
            JobRev is for people aged{' '}
            <strong className="font-semibold">18 and over</strong>. We do not
            knowingly collect data from anyone under 18. If you think a child
            has an account, tell us and we will delete it.
          </p>
        </LegalSection>

        <LegalSection title="11. Cookies and browser storage">
          <p>
            JobRev stores a small amount of data in your browser only to work:
            to keep you signed in, and to remember which reminders you
            dismissed. Your first name is used only to greet you inside JobRev.
          </p>
        </LegalSection>

        <LegalSection title="12. Changes to this policy">
          <p>
            We may update this policy. Each version has a version number and an
            effective date. For a meaningful change, we will tell you in the app
            and ask you to agree again.
          </p>
        </LegalSection>

        <LegalSection title="13. Contact and complaints">
          <p>
            Bolajoko Opeoluwa Michael, <SupportEmailLink />.
          </p>
        </LegalSection>
      </div>
    </div>
  );
}

export function LegalPage({ document, onBack }: LegalPageProps) {
  const title =
    document === 'privacy'
      ? 'JobRev Privacy Policy'
      : 'JobRev Terms of Service';

  return (
    <div className="min-h-screen bg-paper text-ink">
      <main className="max-w-[70ch] mx-auto px-5 sm:px-8 py-8 sm:py-12">
        <div className="mb-4">
          <button
            type="button"
            onClick={onBack}
            className="-ml-2 inline-flex items-center gap-2 min-h-[44px] px-2 text-sm font-medium text-terracotta hover:text-terracotta/80 transition-colors rounded-[3px] cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta"
          >
            <span aria-hidden="true">&larr;</span>
            <span>Back</span>
          </button>
        </div>

        <header className="mb-7">
          <h1 className="font-serif text-[2rem] sm:text-[2.375rem] font-medium leading-[1.12] tracking-[-0.02em] text-ink [text-wrap:balance]">
            {title}
          </h1>
          <p className="mt-3 text-sm text-muted">
            Version v1 &middot; Effective date: 30th November, 2026
          </p>
          <div className="mt-4" aria-hidden="true">
            <div className="h-[2px] w-full bg-ink" />
            <div className="mt-[3px] h-[1px] w-full bg-rule" />
          </div>
        </header>

        {document === 'terms' ? (
          <TermsOfServiceContent />
        ) : (
          <PrivacyPolicyContent />
        )}
      </main>
    </div>
  );
}
