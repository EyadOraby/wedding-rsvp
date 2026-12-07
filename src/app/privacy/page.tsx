import type { Metadata } from "next";
import { Logo } from "@/components/app/Logo";
import { APP_NAME } from "@/config/app";
import { PRIVACY_NOTICE, PRIVACY_VERSION } from "@/lib/privacy";

export const metadata: Metadata = { title: `Privacy notice · ${APP_NAME}` };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-12">
      <Logo />
      <h1 className="mt-10 text-4xl font-semibold text-stone-900">
        {PRIVACY_NOTICE.title}
      </h1>
      <p className="mt-2 text-sm text-stone-500">Version {PRIVACY_VERSION}</p>
      <p className="mt-8 text-lg leading-8 text-stone-700">
        {PRIVACY_NOTICE.intro}
      </p>
      {PRIVACY_NOTICE.sections.map((s) => (
        <section key={s.heading} className="mt-8">
          <h2 className="text-xl font-semibold text-stone-900">{s.heading}</h2>
          <p className="mt-2 leading-7 text-stone-700">{s.text}</p>
        </section>
      ))}
    </main>
  );
}
