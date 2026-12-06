import Link from "next/link";
import { ArrowUpRightIcon } from "@/components/Icon";

export default function NotFound() {
  return (
    <section className="not-found">
      <p className="micro-label">404 · Not found</p>
      <h1>This page left the frame.</h1>
      <Link className="button button-invert" href="/">Return home <ArrowUpRightIcon /></Link>
    </section>
  );
}
