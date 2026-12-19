"use client";

import { useState } from "react";

type Goal = {
  id: number;
  title: string;
  detail: string;
  done: boolean;
};

export default function Home() {
  const [goals, setGoals] = useState<Goal[]>([
    { id: 1, title: "Practice piano", detail: "30 minutes", done: false },
    { id: 2, title: "Read a book", detail: "20 pages", done: false },
  ]);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");

  const completed = goals.filter((goal) => goal.done).length;
  const progress = goals.length
    ? Math.round((completed / goals.length) * 100)
    : 0;

  function addGoal(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!title.trim()) return;

    const newGoal: Goal = {
      id: Date.now(),
      title: title.trim(),
      detail: detail.trim() || "Personal goal",
      done: false,
    };

    setGoals((current) => [...current, newGoal]);
    setTitle("");
    setDetail("");
    setShowForm(false);
  }

  function toggleGoal(id: number) {
    setGoals((current) =>
      current.map((goal) =>
        goal.id === id ? { ...goal, done: !goal.done } : goal
      )
    );
  }

  function deleteGoal(id: number) {
    setGoals((current) => current.filter((goal) => goal.id !== id));
  }

  return (
    <main className="min-h-screen bg-[#F8F8F2] px-5 py-8 text-[#26352E]">
      <div className="mx-auto max-w-2xl">

        <header className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-[#789080]">YOUR SPACE</p>
            <h1 className="text-3xl font-bold">highfive.</h1>
          </div>
          <span className="rounded-full bg-[#E2EEE4] px-4 py-2 text-sm font-semibold">
            ✦ Your day
          </span>
        </header>

        <section className="mt-10 rounded-3xl bg-[#DDEDE0] p-7">
          <p className="text-sm font-semibold text-[#607D68]">
            SMALL STEPS, BIG PROGRESS
          </p>
          <h2 className="mt-3 text-3xl font-bold">Make today count.</h2>
          <p className="mt-2 text-[#607D68]">
            Every little win moves you forward.
          </p>

          <div className="mt-7 flex items-end justify-between">
            <span className="text-sm font-semibold">Today's progress</span>
            <span className="text-2xl font-bold">{progress}%</span>
          </div>

          <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/70">
            <div
              className="h-full rounded-full bg-[#70977A] transition-all"
              style={{ width: `${progress}%` }}
            />
          </div>

          <p className="mt-3 text-sm text-[#607D68]">
            {completed} of {goals.length} goals completed
          </p>
        </section>

        <section className="mt-9">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold">Today's goals</h2>
            <button
              onClick={() => setShowForm(!showForm)}
              className="rounded-full bg-[#70977A] px-5 py-2 text-sm font-semibold text-white transition hover:bg-[#5E8066]"
            >
              {showForm ? "Cancel" : "+ Add goal"}
            </button>
          </div>

          {showForm && (
            <form
              onSubmit={addGoal}
              className="mt-4 space-y-3 rounded-2xl border border-[#E8EAE2] bg-white p-5"
            >
              <label className="block text-sm font-semibold">
                Goal name
                <input
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Go for a walk"
                  required
                  className="mt-2 w-full rounded-xl border border-[#E5E9E2] p-3 font-normal outline-none focus:border-[#70977A]"
                />
              </label>

              <label className="block text-sm font-semibold">
                Description
                <input
                  value={detail}
                  onChange={(e) => setDetail(e.target.value)}
                  placeholder="e.g. 20 minutes"
                  className="mt-2 w-full rounded-xl border border-[#E5E9E2] p-3 font-normal outline-none focus:border-[#70977A]"
                />
              </label>

              <button
                type="submit"
                className="w-full rounded-xl bg-[#70977A] p-3 font-semibold text-white hover:bg-[#5E8066]"
              >
                Create goal
              </button>
            </form>
          )}

          <div className="mt-4 space-y-3">
            {goals.map((goal) => (
              <div
                key={goal.id}
                className="flex items-center gap-3 rounded-2xl border border-[#E8EAE2] bg-white p-5"
              >
                <button
                  onClick={() => toggleGoal(goal.id)}
                  aria-label={`Mark ${goal.title} ${goal.done ? "incomplete" : "complete"}`}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${
                    goal.done
                      ? "border-[#70977A] bg-[#70977A] text-white"
                      : "border-[#CBD3C9]"
                  }`}
                >
                  {goal.done ? "✓" : ""}
                </button>

                <div className="min-w-0 flex-1">
                  <p className={`font-semibold ${goal.done ? "text-[#91A096] line-through" : ""}`}>
                    {goal.title}
                  </p>
                  <p className="mt-1 text-sm text-[#91A096]">
                    {goal.detail}
                  </p>
                </div>

                <button
                  onClick={() => deleteGoal(goal.id)}
                  aria-label={`Delete ${goal.title}`}
                  className="rounded-lg px-2 py-1 text-sm text-[#A0AA9F] hover:bg-[#F8F8F2] hover:text-red-500"
                >
                  Delete
                </button>
              </div>
            ))}

            {goals.length === 0 && (
              <p className="rounded-2xl bg-white p-6 text-center text-sm text-[#91A096]">
                No goals yet. Add your first one!
              </p>
            )}
          </div>
        </section>

        <section className="mt-9 rounded-3xl bg-[#F0EBDD] p-6">
          <p className="text-sm font-semibold text-[#9B8967]">
            FRIENDS MAKE IT BETTER
          </p>
          <h2 className="mt-2 text-xl font-bold">Progress together.</h2>
          <p className="mt-2 text-sm text-[#82765F]">
            Your friends and challenges will live here. More soon.
          </p>
        </section>

        <footer className="mt-10 pb-5 text-center text-xs text-[#A0AA9F]">
          A little progress every day. ✦
        </footer>

      </div>
    </main>
  );
}
