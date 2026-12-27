import Link from "next/link";

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-[#f8f6ef] px-5 py-8 text-[#373b35]">
      <div className="mx-auto max-w-2xl rounded-3xl bg-[#fffefa] p-6 shadow-sm sm:p-10">
        <header className="mb-8 flex items-center justify-between border-b border-[#f0eee6] pb-4">
          <Link
            href="/"
            className="text-sm font-semibold text-[#849887] hover:text-[#5d7862]"
          >
            ← Back to dashboard
          </Link>
          <span className="text-xl font-bold text-[#8276c9]">
            highfive <span className="text-[#9bb89e]">✳</span>
          </span>
        </header>

        <p className="text-xs font-bold uppercase tracking-widest text-[#91ad96]">
          Privacy Policy
        </p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight">
          How Highfive handles your data
        </h1>
        <p className="mt-2 text-sm text-[#85877d]">
          Last updated: December 27, 2026
        </p>

        <div className="mt-8 space-y-6 text-sm leading-7 text-[#555a50]">
          <section>
            <h2 className="text-base font-bold text-[#373b35]">
              1. Data we collect
            </h2>
            <p className="mt-2">
              To run Highfive, we store only the information needed for your
              account and goals:
            </p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                <strong>Account info:</strong> Your email address and login
                credentials (managed by Supabase Auth).
              </li>
              <li>
                <strong>Profile info:</strong> Display name, username, bio,
                and optional profile picture.
              </li>
              <li>
                <strong>App activity:</strong> Your goals, check-ins, focus
                session counts, follows, feed posts, and Highfive reactions.
              </li>
              <li>
                <strong>Proof uploads:</strong> Photos or videos you choose to
                upload to complete competition goals.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#373b35]">
              2. How we use and share your data
            </h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>
                Your profile, posts, and submitted competition proof are visible
                to you and users who follow you inside Highfive.
              </li>
              <li>
                Uploaded proof files are stored in a private Supabase Storage
                bucket protected by access policies—they are not publicly
                indexed.
              </li>
              <li>
                We do <strong>not</strong> sell your personal data.
              </li>
              <li>
                We do <strong>not</strong> share your data with ad networks.
              </li>
              <li>
                We do <strong>not</strong> send your data or uploads to AI
                models for training.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="text-base font-bold text-[#373b35]">
              3. Deleting your data
            </h2>
            <p className="mt-2">
              You can delete your own posts directly from your profile or feed.
              If you would like your account and all associated proof uploads
              permanently deleted, reach out to us using the contact email below
              and we will remove them.
            </p>
          </section>

          <section className="rounded-2xl bg-[#f5f4ec] p-5">
                      <h2 className="text-base font-bold text-[#373b35]">4. Contact</h2>
                      <p className="mt-1">
                        Questions about this policy or your data? Email us at{" "}
                        <a
                          href="mailto:arden.quan@gmail.com"
                          className="font-semibold text-[#7165b5] underline"
                        >
                          arden.quan@gmail.com
                        </a>{" "}
                        or{" "}
                        <a
                          href="mailto:kevin7272019@gmail.com"
                          className="font-semibold text-[#7165b5] underline"
                        >
                          kevin7272019@gmail.com
                        </a>
                        .
                      </p>
                    </section>
        </div>
      </div>
    </main>
  );
}
