import { useId, useRef, useState, type FormEvent } from "react";

const fields = [
  { name: "name", label: "Full name", type: "text", autoComplete: "name", maxLength: 120 },
  { name: "email", label: "Email address", type: "email", autoComplete: "email", maxLength: 254 },
  { name: "phone", label: "Phone number", type: "tel", autoComplete: "tel", maxLength: 32 },
] as const;

export function WaitlistForm() {
  const id = useId();
  const pending = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;

    const form = new FormData(event.currentTarget);
    pending.current = true;
    setSubmitting(true);
    setError("");
    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.get("name"),
          email: form.get("email"),
          phone: form.get("phone"),
        }),
      });
      const result = await response.json();
      if (response.ok && result?.success === true) {
        setJoined(true);
      } else {
        setError(
          response.status === 400 && typeof result?.error === "string"
            ? result.error
            : response.status === 429
              ? "Too many attempts. Please wait a minute and try again."
              : "We couldn't save your signup. Please try again.",
        );
      }
    } catch {
      setError("We couldn't save your signup. Please try again.");
    } finally {
      pending.current = false;
      setSubmitting(false);
    }
  }

  return (
    <div className="w-full max-w-md text-left">
      <div role="status">
        {joined && <p className="rounded-lg bg-card p-4 font-medium">You're on the LYFEOS waitlist.</p>}
      </div>
      {!joined && (
        <form onSubmit={submit} aria-describedby={`${id}-purpose`} className="grid gap-4">
          {fields.map((field) => (
            <div key={field.name} className="grid gap-1.5">
              <label htmlFor={`${id}-${field.name}`} className="text-sm font-medium">{field.label}</label>
              <input
                id={`${id}-${field.name}`}
                name={field.name}
                type={field.type}
                autoComplete={field.autoComplete}
                maxLength={field.maxLength}
                required
                readOnly={submitting}
                className="min-h-11 w-full rounded-lg bg-card px-3 py-2 text-base text-foreground ring-1 ring-inset ring-foreground/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              />
            </div>
          ))}
          <p id={`${id}-purpose`} className="text-sm leading-relaxed text-muted-foreground">
            We’ll use your contact details to manage the waitlist and email you about access.{" "}
            <a href="/privacy" className="underline underline-offset-2 hover:text-foreground">Privacy notice</a>
          </p>
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-primary px-6 py-3 font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {submitting ? "Joining…" : "Join the waitlist"}
          </button>
        </form>
      )}
    </div>
  );
}
