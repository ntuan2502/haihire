import { z } from "zod";
import { NOTE_CONTENT_MAX_LENGTH } from "../constants";

export const noteContentSchema = z.object({
  content: z
    .string()
    .trim()
    .min(1, "Note content cannot be empty")
    .max(
      NOTE_CONTENT_MAX_LENGTH,
      `Note content must be at most ${NOTE_CONTENT_MAX_LENGTH} characters`,
    ),
});

export type NoteContentSchema = z.infer<typeof noteContentSchema>;
