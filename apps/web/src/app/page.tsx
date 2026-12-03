import { AuditForm } from "@/components/AuditForm";
import { ServerStatus } from "@/components/ServerStatus";

const features = [
  { title: "Accessibility", text: "Runs axe-core in a real browser and finds WCAG problems on the live page." },
  { title: "Performance", text: "Measures LCP, server response time, load time and page weight." },
  { title: "AI fixes", text: "Explains each issue in plain English and writes the corrected code." },
];

export default function HomePage() {
  return (
    <div className="space-y-10">
      <section className="space-y-4 pt-6 text-center">
        <h1 className="text-4xl font-extrabold tracking-tight sm:text-5xl">
          Find and <span className="text-brand-600">fix</span> what&apos;s wrong with any website
        </h1>
        <p className="mx-auto max-w-2xl text-lg text-slate-600">
          Paste a URL. FixMyUI audits accessibility, performance and SEO in a real browser, then uses AI to
          generate the code that fixes each problem.
        </p>
      </section>

      <section className="mx-auto max-w-2xl space-y-3">
        <ServerStatus />
        <AuditForm />
      </section>

      <section className="grid gap-4 sm:grid-cols-3" aria-label="Features">
        {features.map((f) => (
          <div key={f.title} className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-semibold">{f.title}</h2>
            <p className="mt-1 text-sm text-slate-600">{f.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
