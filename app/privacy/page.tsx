export const metadata = { title: "Privacy · Explain Better" };

export default function PrivacyPage() {
  const contact = process.env.NEXT_PUBLIC_CONTACT_EMAIL;
  return (
    <article className="space-y-4 leading-relaxed">
      <h1 className="text-2xl font-semibold tracking-tight">Privacy</h1>
      <p>
        Explain Better is a practice tool. Here is what happens to what you write, in plain words.
      </p>
      <h2 className="pt-2 font-semibold">Your answers and AI feedback</h2>
      <p>
        When you ask for feedback, your answer and the challenge are sent to Google&apos;s Gemini
        API. We use Gemini&apos;s free tier. On the free tier, Google may use what is sent and what
        it returns to improve its products, and people at Google may review it. Please don&apos;t
        include personal or confidential information in your answers.
      </p>
      <h2 className="pt-2 font-semibold">What we store</h2>
      <p>
        We create an anonymous account for you automatically, so you can start without signing up.
        We store your drafts, your submitted answers and the feedback on them, linked to that
        account. Only you can see them. For each AI request we also keep basic technical details
        (which model, how long it took, whether it worked) and a one-way scrambled version of your
        IP address to prevent abuse. We do not store your actual IP address.
      </p>
      <h2 className="pt-2 font-semibold">Deleting your data</h2>
      <p>
        Deleting your account deletes your answers and feedback.
        {contact ? (
          <>
            {" "}
            To ask for deletion, email <span className="font-medium">{contact}</span>.
          </>
        ) : null}
      </p>
    </article>
  );
}
