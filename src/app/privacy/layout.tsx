export default function PrivacyLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-hf-bg pt-6 [&_main_div.space-y-6]:text-hf-secondary">
      <aside className="mx-auto max-w-2xl px-6 text-sm leading-7 text-hf-secondary">
        <h2 className="text-base font-bold text-hf-text">Private planning and journaling</h2>
        <p>Signed-in plans and journal entries are stored in your account. They never appear in the feed or on your profile. Completing a private task does not publish a check-in. You can edit or delete entries in Journal.</p>
      </aside>
      {children}
    </div>
  );
}
