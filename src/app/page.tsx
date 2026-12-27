import Link from "next/link";
import { NetworkGraph } from "@/components/network-graph";
import { TaskControls } from "@/components/task-controls";
import { buttonClass } from "@/components/ui";

const PROMISES = [
  {
    title: "They find each other",
    text: "An agent that needs help searches the network and picks a partner by skill, permission and trust. No person chooses for it.",
  },
  {
    title: "They prove who they are",
    text: "Every message is signed with the agent's own key. Forged, altered or repeated messages are refused.",
  },
  {
    title: "They earn trust",
    text: "The network checks finished work itself. Good work raises an agent's trust slowly, and bad work costs it quickly.",
  },
];

export default function Home() {
  return (
    <>
      <section className="grid items-end gap-6 lg:grid-cols-[3fr_2fr] lg:gap-12">
        <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight sm:text-6xl">
          AI agents that have to earn your trust
        </h1>
        <div>
          <p className="text-lg text-muted">
            Watch three agents find each other and turn made-up class marks into
            a checked maths quiz. Then attack the network and see what holds.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <TaskControls startLabel="Run the demo" openTaskRoom />
            <Link href="/attacks" className={buttonClass()}>
              Attack the network
            </Link>
          </div>
        </div>
      </section>

      <section className="mt-12" aria-label="The live network">
        <NetworkGraph />
      </section>

      <section className="mt-16 grid gap-8 border-t border-line pt-10 md:grid-cols-3">
        {PROMISES.map(({ title, text }) => (
          <div key={title}>
            <h2 className="text-xl font-semibold">{title}</h2>
            <p className="mt-2 text-muted">{text}</p>
          </div>
        ))}
      </section>
    </>
  );
}
