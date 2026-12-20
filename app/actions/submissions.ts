"use server";

import { redirect } from "next/navigation";
import { storeSubmission, validateSubmission, type SubmissionKind } from "@/lib/submissions";

function read(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

export async function submitPublicNote(formData: FormData): Promise<void> {
  const honeypot = read(formData, "website");
  const kindRaw = read(formData, "kind");
  const kind: SubmissionKind =
    kindRaw === "sponsor" || kindRaw === "correction" || kindRaw === "tip" ? kindRaw : "tip";
  const returnTo = kind === "sponsor" ? "/sponsor" : "/submit";

  if (honeypot.trim()) {
    redirect(`${returnTo}?submitted=1`);
  }

  const payload = {
    kind,
    recordId: read(formData, "record_id"),
    agency: read(formData, "agency"),
    sourceId: read(formData, "source_id"),
    subject: read(formData, "subject"),
    organization: read(formData, "organization"),
    message: read(formData, "message"),
    replyEmail: read(formData, "reply_email"),
  };

  const error = validateSubmission(payload);
  if (error) {
    redirect(`${returnTo}?error=${encodeURIComponent(error)}`);
  }

  const result = await storeSubmission(payload);
  if (result !== "stored") {
    redirect(`${returnTo}?error=${encodeURIComponent("The desk cannot store notes in this environment.")}`);
  }
  redirect(`${returnTo}?submitted=1`);
}
