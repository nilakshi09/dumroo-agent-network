import type { Metadata } from "next";
import { ATTACKS } from "@/attacks";
import { AttackLab } from "@/components/attack-lab";

export const metadata: Metadata = { title: "Attack Lab" };

export default function AttacksPage() {
  return (
    <AttackLab
      attacks={ATTACKS.map(({ id, title, summary }) => ({ id, title, summary }))}
    />
  );
}
