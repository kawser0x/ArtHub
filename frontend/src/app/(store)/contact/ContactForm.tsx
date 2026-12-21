"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";

export default function ContactForm() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<"both" | "admin" | null>(null);
  const [length, setLength] = useState(0);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const value = (name: string) => String(fields.get(name) ?? "").trim();
    const data = {
      name: value("name"),
      email: value("email"),
      topic: value("topic"),
      message: value("message"),
    };
    if (!data.name || !data.message) {
      setError("Enter your name and a message. Spaces alone aren’t enough.");
      form
        .querySelector<HTMLElement>(!data.name ? "[name=name]" : "textarea")
        ?.focus();
      return;
    }
    setError("");
    setBusy(true);
    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (
        response.status === 204 ||
        (response.status === 200 &&
          (await response.json()).confirmationSent === false)
      ) {
        setSent(response.status === 204 ? "both" : "admin");
        setLength(0);
      } else if (response.status === 429)
        setError(
          "Too many attempts. Please wait 15 minutes before trying again.",
        );
      else if (response.status === 400)
        setError("Check your name, email address and message, then try again.");
      else
        setError(
          "We couldn’t send your message. Your draft is still here. Please try again later.",
        );
    } catch {
      setError(
        "We couldn’t confirm delivery. Check your connection before trying again.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (sent)
    return (
      <section className="letter sent-letter" role="status">
        <span aria-hidden="true">✓</span>
        <h2>Message sent</h2>
        <p>
          {sent === "both"
            ? "We sent a confirmation to your email. Our team will reply there."
            : "Our team received your message, but we couldn’t send the confirmation email. You don’t need to submit again."}
        </p>
        <button className="ah-button" onClick={() => setSent(null)}>
          Send another message
        </button>
      </section>
    );
  return (
    <form
      className="letter market"
      method="post"
      onSubmit={submit}
      aria-label="Contact ArtHub"
    >
      <h2>Send a message</h2>
      <fieldset disabled={busy}>
        <label>
          Your name
          <input
            required
            name="name"
            autoComplete="name"
            maxLength={100}
            placeholder="Full name"
          />
        </label>
        <label>
          Email address
          <input
            required
            type="email"
            autoComplete="email"
            name="email"
            maxLength={254}
            placeholder="you@example.com"
          />
        </label>
        <label>
          Topic
          <select required name="topic" defaultValue="">
            <option disabled value="">
              Select a topic
            </option>
            {[
              "Artwork",
              "Orders",
              "Account",
              "Billing",
              "Privacy",
              "Feedback",
              "Other",
            ].map((topic) => (
              <option key={topic}>{topic}</option>
            ))}
          </select>
        </label>
        <label>
          Message
          <textarea
            name="message"
            required
            rows={6}
            maxLength={3000}
            placeholder="How can we help?"
            onChange={(e) => setLength(e.target.value.length)}
          />
        </label>
        <small>{length} / 3000</small>
        <p>
          Leave out passwords and card details. Read our{" "}
          <Link href="/privacy">privacy policy</Link> to see how we use your
          information.
        </p>
        {error && <p role="alert">{error}</p>}
        <button className="ah-button" type="submit">
          {busy ? "Sending…" : "Send message"} <span aria-hidden="true">→</span>
        </button>
      </fieldset>
    </form>
  );
}
