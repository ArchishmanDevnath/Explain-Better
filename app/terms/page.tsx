export const metadata = { title: "Terms" };

export default function TermsPage() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <article className="space-y-4 leading-relaxed">
      <h1 className="text-2xl font-semibold tracking-tight">Terms of use</h1>
      <p className="rounded-xl bg-secondary p-3 text-sm">
        This is a starting draft written in plain English. It is not legal advice.
      </p>

      <h2 className="pt-2 font-semibold">What Explain Better is</h2>
      <p>
        Explain Better is an early practice tool for explaining ideas clearly. It is free while we
        test it, and features may change or stop working without notice.
      </p>

      <h2 className="pt-2 font-semibold">AI feedback</h2>
      <p>
        Feedback, scores and example answers are written by an AI (Google&apos;s Gemini). They can be
        wrong. Use them as coaching, not as facts or professional advice.
      </p>

      <h2 className="pt-2 font-semibold">Your answers</h2>
      <p>
        You own what you write. We store your answers so you can see your progress, and we send them
        to Google&apos;s Gemini API to produce feedback. On the free tier, Google may use them to
        improve its products and people at Google may read them, so please don&apos;t include
        personal or confidential information.
      </p>

      <h2 className="pt-2 font-semibold">Voice answers</h2>
      <p>
        Voice input uses your browser&apos;s speech recognition. In Chrome and Edge, your browser
        sends microphone audio to Google&apos;s or Microsoft&apos;s speech service to turn it into
        text, under their terms. We never receive or store audio, only the resulting text.
        Transcripts can contain mistakes, so please check your text before submitting.
      </p>

      <h2 className="pt-2 font-semibold">Fair use</h2>
      <p>
        Please don&apos;t misuse the service, try to break it, or submit harmful content. There are
        daily limits on AI feedback to keep it available for everyone.
      </p>

      <h2 className="pt-2 font-semibold">Leaving</h2>
      <p>
        You can delete your account and data at any time from the Privacy or Progress page.
        {contact ? (
          <>
            {" "}
            Questions? Email <span className="font-medium">{contact}</span>.
          </>
        ) : null}
      </p>
    </article>
  );
}
