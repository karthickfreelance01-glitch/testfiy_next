"use client";

import Link from "next/link";
import { PublicShell, useInstitution } from "@/components/site";

/** Starter text: replace it with the policies the institution has approved. */
export default function PoliciesView() {
  const inst = useInstitution();
  const name = inst?.shortName ?? "TESTIFY";
  const email = inst?.email ?? "exams@testify.in";
  return (
    <PublicShell>
      <div className="legal max-w-3xl mx-auto">
        <h2 className="font-bold text-3xl mb-2">Terms, privacy and refunds</h2>
        <p className="text-ink-2">These rules apply to every student who registers for a {name} model examination.</p>

        <h4 id="terms">Terms</h4>
        <ul>
          <li>{name} conducts independent model examinations for practice. They are not the official NEET (UG) examination.</li>
          <li>Enter correct details at registration. They are printed on your invoice and scorecard.</li>
          <li>Your login is for you only. Do not share it with another person.</li>
          <li>An examination opens only when the administrator starts it. You can submit it once.</li>
          <li>Do not copy, record or share examination questions.</li>
        </ul>

        <h4 id="privacy">Privacy</h4>
        <ul>
          <li>We keep the details you enter at registration, your payment record, your answers and your results.</li>
          <li>We use them to run your examinations, send your invoice and publish your result.</li>
          <li>Payments are handled by Razorpay. Your card and bank details are not stored on this website.</li>
          <li>
            To correct or remove your details, write to <a href={`mailto:${email}`}>{email}</a>.
          </li>
        </ul>

        <h4 id="refund">Refunds</h4>
        <ul>
          <li>You can ask for a refund up to 72 hours before your first examination.</li>
          <li>Approved refunds go back to the original payment method in 5–7 working days.</li>
          <li>No refund is given after you have started an examination.</li>
        </ul>

        <Link href="/register" className="btn btn-gold mt-6">
          Go to registration
        </Link>
      </div>
    </PublicShell>
  );
}
