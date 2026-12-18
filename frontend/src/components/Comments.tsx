"use client";
import { useEffect, useState, type FormEvent } from "react";
import ConfirmDialog from "./ui/ConfirmDialog";
type Comment = {
  id: string;
  mine: boolean;
  author: string;
  body: string;
  createdAt: string;
};
type Page = { items: Comment[]; more: boolean; purchased: boolean };
export default function Comments({
  id,
  buyer,
}: {
  id: string;
  buyer: boolean;
}) {
  const endpoint = "/api/artworks/" + id + "/comments";
  const [data, setData] = useState<Page>();
  const [offset, setOffset] = useState(0);
  const [version, reload] = useState(0);
  const [edit, setEdit] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint + "?offset=" + offset, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((value) => {
        if (!controller.signal.aborted) {
          setData(value);
          setError("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setError("Comments are unavailable.");
      });
    return () => controller.abort();
  }, [endpoint, offset, version]);
  async function change(
    method: "POST" | "PATCH" | "DELETE",
    commentId?: string,
    event?: FormEvent<HTMLFormElement>,
  ) {
    event?.preventDefault();
    const form = event?.currentTarget;
    const body = form
      ? String(new FormData(form).get("body")).trim()
      : undefined;
    if (form && !body) {
      setError("Enter a comment.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const r = await fetch(
        commentId ? "/api/comments/" + commentId : endpoint,
        {
          method,
          headers: { "Content-Type": "application/json" },
          body: form ? JSON.stringify({ body }) : undefined,
        },
      );
      if (!r.ok) throw Error();
      form?.reset();
      setEdit("");
      if (method === "POST") setOffset(0);
      if (method === "DELETE" && data?.items.length === 1)
        setOffset((n) => Math.max(0, n - 20));
      reload((n) => n + 1);
    } catch {
      setError("Couldn’t save your change. Check your access and try again.");
    } finally {
      setBusy(false);
    }
  }
  function editor(comment?: Comment) {
    return (
      <form
        className="market space-y-3"
        onSubmit={(e) => change(comment ? "PATCH" : "POST", comment?.id, e)}
      >
        <label>
          {comment ? "Edit comment" : "Your comment"}
          <textarea
            name="body"
            required
            rows={3}
            maxLength={2000}
            defaultValue={comment?.body}
          />
        </label>
        <button disabled={busy} className="ah-button">
          {comment ? "Save comment" : "Post comment"}
        </button>
        {comment && (
          <button
            className="ah-button"
            data-tone="quiet"
            type="button"
            onClick={() => setEdit("")}
          >
            Cancel
          </button>
        )}
      </form>
    );
  }
  return (
    <section className="wrap pb-12 space-y-5">
      <h2>Buyer comments</h2>
      {error && (
        <p role="alert">
          {error}{" "}
          <button className="underline" onClick={() => reload((n) => n + 1)}>
            Reload comments
          </button>
        </p>
      )}
      {data && (
        <>
          {buyer && data.purchased ? (
            editor()
          ) : (
            <p>Only buyers who purchased this work can comment.</p>
          )}
          {!data.items.length && <p>No comments yet.</p>}
          {data.items.map((c) => (
            <div key={c.id} className="market-panel space-y-3">
              <strong>{c.author}</strong> ·{" "}
              {new Date(c.createdAt).toLocaleDateString()}
              {edit === c.id ? (
                editor(c)
              ) : (
                <>
                  <p className="whitespace-pre-wrap break-words">{c.body}</p>
                  {buyer && c.mine && (
                    <div>
                      <button
                        className="ah-button"
                        data-tone="quiet"
                        onClick={() => setEdit(c.id)}
                      >
                        Edit comment
                      </button>
                      <ConfirmDialog
                        trigger="Delete comment"
                        title="Delete comment?"
                        message="This action cannot be undone."
                        destructive
                        action="Delete"
                        onConfirm={() => change("DELETE", c.id)}
                      />
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
          {offset > 0 && (
            <button
              className="ah-button"
              onClick={() => setOffset(offset - 20)}
            >
              Newer
            </button>
          )}
          {data.more && (
            <button
              className="ah-button"
              onClick={() => setOffset(offset + 20)}
            >
              Older
            </button>
          )}
        </>
      )}
    </section>
  );
}
