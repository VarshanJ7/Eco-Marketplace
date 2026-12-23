import { z } from 'zod';
import { AppError } from './errors';

/** Checks request data and turns problems into one plain message per form field. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.infer<T> {
  const result = schema.safeParse(data ?? {});
  if (result.success) return result.data;
  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) fields[String(issue.path[0] ?? 'form')] ??= issue.message;
  throw new AppError(422, Object.values(fields)[0] ?? 'Please check the form.', fields);
}

export const text = (label: string, max: number, min = 1) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(1, `${label} is required.`)
    .min(min, `${label} must be at least ${min} characters.`)
    .max(max, `${label} must be ${max} characters or less.`);

export const optionalText = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be ${max} characters or less.`)
    .nullish()
    .transform((value) => value || null);

export const money = z.coerce
  .number({ error: 'Enter an amount in RM.' })
  .positive('Enter an amount above RM 0.')
  .max(99_999.99, 'The amount must be below RM 100,000.')
  .transform((value) => Math.round(value * 100) / 100)
  .refine((value) => value > 0, 'Enter an amount above RM 0.');

export const page = z.coerce.number().int().min(1).max(10_000).catch(1);
