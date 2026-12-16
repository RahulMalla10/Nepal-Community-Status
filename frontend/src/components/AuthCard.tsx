import type { ReactNode } from "react";

export default function AuthCard({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  return (
    <section className="mx-auto flex min-h-[calc(100vh-15rem)] max-w-md items-center py-8">
      <div className="auth-card-enter w-full rounded-xl border border-[var(--color-border)] bg-white p-6 shadow-lg shadow-slate-900/5 sm:p-8">
        <p className="text-sm font-semibold text-teal-800">
          Nepal Community Status
        </p>
        <h1 className="mt-2 text-3xl font-semibold">{title}</h1>
        <p className="mt-2 text-sm text-[var(--color-muted)]">{subtitle}</p>
        {children}
      </div>
    </section>
  );
}
