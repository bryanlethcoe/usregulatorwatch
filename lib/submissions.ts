import { hasDatabaseUrl, query } from "@/lib/db";
import { isUndefinedTableError, tableExists } from "@/lib/tables";

export type SubmissionKind = "tip" | "correction" | "sponsor";

export type SubmissionInput = {
  kind: SubmissionKind;
  recordId?: string;
  agency?: string;
  sourceId?: string;
  subject?: string;
  organization?: string;
  message: string;
  replyEmail?: string;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function submissionsTableReady(): Promise<boolean> {
  return tableExists("public_submissions");
}

function clip(value: string | undefined, max: number): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed.slice(0, max);
}

export function validateSubmission(input: SubmissionInput): string | null {
  if (!input.message.trim()) return "Please include a short note.";
  if (input.message.trim().length < 12) return "Please add a bit more detail.";
  if (input.replyEmail && !EMAIL_PATTERN.test(input.replyEmail.trim())) {
    return "Enter a valid reply email, or leave that field blank.";
  }
  return null;
}

export async function storeSubmission(input: SubmissionInput): Promise<"stored" | "unavailable"> {
  if (!hasDatabaseUrl()) return "unavailable";
  if (!(await submissionsTableReady())) return "unavailable";

  try {
    await query(
      `
      INSERT INTO public_submissions (
        kind, record_id, agency, source_id, subject, organization, message, reply_email
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      `,
      [
        input.kind,
        clip(input.recordId, 120) ?? null,
        clip(input.agency, 40) ?? null,
        clip(input.sourceId, 80) ?? null,
        clip(input.subject, 200) ?? null,
        clip(input.organization, 160) ?? null,
        input.message.trim().slice(0, 4000),
        clip(input.replyEmail, 200) ?? null,
      ],
    );
    return "stored";
  } catch (error) {
    if (isUndefinedTableError(error)) return "unavailable";
    throw error;
  }
}
