import type { Express } from "express";
import { storage } from "../storage";
import { z } from "zod";

const waitlistSchema = z.object({
  name: z.string().trim().min(1, "Enter your full name.").max(120),
  email: z.string().trim().max(254).email("Enter a valid email address."),
  phone: z.string().trim().max(32).refine((value) => {
    const digits = value.replace(/\D/g, "");
    return /^\+?[\d ().-]+$/.test(value) && digits.length >= 7 && digits.length <= 15;
  }, "Enter a valid phone number."),
  referralSource: z.string().trim().max(120).optional(),
});

export function registerWaitlistRoutes(app: Express) {
  app.post("/api/waitlist", async (req, res) => {
    try {
      const parsed = waitlistSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: parsed.error.errors[0].message });
      }

      await storage.addWaitlistEmail(parsed.data);
      res.json({ success: true });
    } catch {
      // The database error can include private signup data in its parameters.
      console.error("Waitlist signup could not be stored.");
      res.status(500).json({ error: "Failed to join waitlist. Please try again." });
    }
  });
}
