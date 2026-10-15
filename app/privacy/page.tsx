import { DeleteAccount } from "@/components/small-forms";

export const metadata = { title: "Privacy" };

export default function PrivacyPage() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <article className="mx-auto max-w-2xl animate-rise space-y-4 text-[1.0625rem] leading-relaxed">
      <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Privacy</h1>
      <p className="rounded-2xl bg-info px-4 py-3 text-sm text-info-foreground">
        This is a starting draft written in plain English. It is not legal advice.
      </p>

      <h2 className="pt-6 font-display text-2xl font-semibold tracking-tight">What we store</h2>
      <p>
        We create an anonymous account for you automatically, so you can start without signing up.
        We store your drafts, the answers you submit and the feedback on them, linked to that
        account. Only you can see them. If you choose to save your progress, we also store your
        email address so we can send you a sign-in link.
      </p>

      <h2 className="pt-6 font-display text-2xl font-semibold tracking-tight">AI feedback (Google Gemini)</h2>
      <p>
        When you ask for feedback, your answer and the challenge are sent to Google&apos;s Gemini
        API. We use Gemini&apos;s free tier. On the free tier, Google may use what is sent and what
        it returns to improve its products, and people at Google may read it. Please don&apos;t put
        personal or confidential information in your answers.
      </p>

      <h2 className="pt-6 font-display text-2xl font-semibold tracking-tight">Voice answers</h2>
      <p>
        If you use &ldquo;Speak your answer&rdquo;, your browser turns your speech into text. In
        Chrome and Edge, the browser sends your microphone audio to its own speech service (Google&apos;s
        or Microsoft&apos;s) to do this. We never receive or store any audio, only the text that ends
        up in your answer box, plus how long you spoke.
      </p>

      <h2 className="pt-6 font-display text-2xl font-semibold tracking-tight">Analytics (PostHog)</h2>
      <p>
        We use PostHog to count things like &ldquo;an answer was submitted&rdquo; or &ldquo;feedback
        was viewed&rdquo;, so we can tell whether the product helps. These events are linked to your
        account ID only. We never send your answers or your email to PostHog.
      </p>

      <h2 className="pt-6 font-display text-2xl font-semibold tracking-tight">Abuse prevention</h2>
      <p>
        For each AI request we keep basic technical details (which model, how long it took, whether
        it worked) and a one-way scrambled version of your IP address, to enforce daily limits. We
        do not store your actual IP address.
      </p>

      <h2 className="pt-6 font-display text-2xl font-semibold tracking-tight">Deleting your data</h2>
      <p>
        You can delete your account at any time. This permanently deletes your answers, feedback and
        drafts.
      </p>
      <DeleteAccount />

      <h2 className="pt-6 font-display text-2xl font-semibold tracking-tight">Contact</h2>
      <p>
        {contact ? (
          <>
            Questions? Email <span className="font-medium">{contact}</span>.
          </>
        ) : (
          "Questions? Use the feedback link at the bottom of the page."
        )}
      </p>
    </article>
  );
}
