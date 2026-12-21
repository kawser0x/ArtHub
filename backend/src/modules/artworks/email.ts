import type { Pool } from "pg";

type Publication = {
  artwork: string;
  recipient: "admin" | "artist";
  attempts: number;
  title: string;
  category: string;
  price_cents: number;
  is_print: boolean;
  name: string;
  email: string | null;
  removed_at: Date | null;
};

type Message = { to: string; subject: string; text: string };

function notice(job: Publication, to: string, base: string): Message {
  const admin = job.recipient === "admin";
  const line = (value: string) => value.replace(/\s+/g, " ").trim();
  const artwork = new URL("/artworks/" + job.artwork, base).href;
  return {
    to,
    subject: admin
      ? "ArtHub: New artwork published"
      : "Your artwork is live on ArtHub",
    text: [
      admin
        ? `${line(job.name)} published a new artwork.`
        : "Your artwork is now available in the ArtHub gallery.",
      "",
      `Title: ${line(job.title)}`,
      `Category: ${line(job.category)}`,
      `Type: ${job.is_print ? "Print" : "Original"}`,
      `Price: $${(job.price_cents / 100).toFixed(2)} USD`,
      "",
      admin ? "Review the artwork:" : "View your artwork:",
      artwork,
    ].join("\n"),
  };
}

export async function deliverPublicationEmails(
  pool: Pool,
  base: string,
  admin: string | undefined,
  send: (message: Message) => Promise<unknown>,
) {
  for (let i = 0; i < 20; i++) {
    // Claim one recipient at a time and release the connection before SMTP.
    const {
      rows: [job],
    } = await pool.query<Publication>(
      `WITH claimed AS (
        UPDATE publication_emails SET attempts=attempts+1, next_attempt=now()+interval '10 minutes'
        WHERE (artwork,recipient) IN (
          SELECT artwork,recipient FROM publication_emails
          WHERE next_attempt<=now() AND (recipient='artist' OR $1::boolean)
          ORDER BY next_attempt LIMIT 1 FOR UPDATE SKIP LOCKED
        ) RETURNING *
      )
      SELECT c.*, a.title, a.category, a.price_cents, a.is_print, a.removed_at,
             u.name, CASE WHEN u.email_verified THEN u.email END AS email
      FROM claimed c JOIN artworks a ON a.id=c.artwork JOIN users u ON u.id=a.artist`,
      [!!admin],
    );
    if (!job) return;
    const key = [job.artwork, job.recipient, job.attempts];
    const to = job.removed_at
      ? null
      : job.recipient === "admin"
        ? admin
        : job.email;
    if (to) {
      try {
        await send(notice(job, to, base));
      } catch {
        console.warn("Publication email delivery deferred");
        await pool.query(
          `UPDATE publication_emails SET next_attempt=now()+$4*interval '1 minute'
           WHERE artwork=$1 AND recipient=$2 AND attempts=$3`,
          [...key, Math.min(60, 2 ** (job.attempts - 1))],
        );
        continue;
      }
    }
    await pool.query(
      `UPDATE publication_emails SET next_attempt=NULL, sent_at=CASE WHEN $4 THEN now() END
       WHERE artwork=$1 AND recipient=$2 AND attempts=$3`,
      [...key, !!to],
    );
  }
}
