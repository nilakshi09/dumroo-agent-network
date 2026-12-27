import Link from "next/link";
import { buttonClass, PageTitle } from "@/components/ui";

export default function NotFound() {
  return (
    <>
      <PageTitle title="There is nothing at this address">
        The page or agent may have been renamed.
      </PageTitle>
      <Link href="/network" className={`${buttonClass("primary")} mt-6`}>
        See the network
      </Link>
    </>
  );
}
