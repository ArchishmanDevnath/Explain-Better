import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { RESEARCH_SOURCES } from "@/lib/research-sources";

export const metadata = {
  title: "Why bother?",
  description: "What research suggests about explaining ideas to someone else, and what it can't promise.",
};

const APPLIED = [
  {
    title: "You write for a named person",
    body: "Every challenge says who you're explaining to. Experts easily forget what beginners don't know, so a real audience keeps you honest.",
  },
  {
    title: "Explaining shows you the gaps",
    body: "Writing it out is where “I know this” meets “wait, how does that work?”. That moment is the point, not a failure.",
  },
  {
    title: "Feedback tells you what to do next",
    body: "You get one priority fix, quotes from your own words, and scores on six parts of clarity, not a vague grade.",
  },
  {
    title: "You revise, then compare",
    body: "Practice works best with a second try. You rewrite with the feedback in mind and see what changed.",
  },
];

export default function WhyPage() {
  return (
    <article className="mx-auto max-w-3xl space-y-12 leading-relaxed">
      <section className="animate-rise max-w-2xl space-y-4">
        <h1 className="font-display text-4xl font-semibold tracking-tight sm:text-5xl">Why bother?</h1>
        <p className="font-display text-xl leading-snug sm:text-2xl">
          Because explaining something to another person is one of the quickest ways to find out
          what you actually understand, and to get clearer about it.
        </p>
        <p className="text-muted-foreground">
          Most of us feel we understand things better than we do. Writing an explanation for a
          specific person, getting feedback and trying again is a simple, repeatable way to close
          that gap.
        </p>
      </section>

      <section className="space-y-3" aria-labelledby="research-title">
        <h2 id="research-title" className="font-display text-2xl font-semibold tracking-tight">
          What research suggests
        </h2>
        <ul className="grid gap-4">
          {RESEARCH_SOURCES.map((s) => (
            <li key={s.id} className="rounded-3xl border bg-card p-6 shadow-soft">
              <p className="text-[1.0625rem]">{s.finding}</p>
              <p className="mt-3 text-xs text-muted-foreground">
                {s.authors} ({s.year}). {s.title}. <em>{s.journal}</em>, {s.citation}.{" "}
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="break-all underline underline-offset-4 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {s.url.replace("https://", "")}
                </a>
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="relative overflow-hidden rounded-3xl border border-primary/25 bg-accent p-6 shadow-soft sm:p-8" aria-labelledby="honest-title">
        <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-primary" />
        <h2 id="honest-title" className="font-display text-2xl font-semibold tracking-tight">
          What we can&apos;t promise
        </h2>
        <p className="mt-2">
          The research supports a fairly narrow idea: explaining and writing for someone else shows
          you the gaps in your understanding and can make you clearer. The links from there to
          better decisions, a better career or a better life are plausible, but they are indirect
          and these studies don&apos;t prove them. Most of these studies were also with students, in
          specific settings. We think the practice is worth it, but we won&apos;t promise outcomes we
          can&apos;t show.
        </p>
      </section>

      <section className="space-y-3" aria-labelledby="applied-title">
        <h2 id="applied-title" className="font-display text-2xl font-semibold tracking-tight">
          How Explain Better uses this
        </h2>
        <ul className="grid gap-4 sm:grid-cols-2">
          {APPLIED.map((a) => (
            <li key={a.title} className="lift rounded-3xl border bg-card p-6 shadow-soft">
              <h3 className="font-display text-lg font-semibold">{a.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{a.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <Link href="/" className={buttonVariants({ size: "lg", className: "h-14 w-full text-base" })}>
        Start
      </Link>
    </article>
  );
}
