import { z } from 'zod';
import { LOGIN_ISSUES, LOGIN_METHODS } from '../types';

const todayIso = () => new Date().toISOString().slice(0, 10);

export const recoveryRequestSchema = z
  .object({
    uid: z
      .string()
      .trim()
      .regex(/^\d{6,14}$/, 'PUBG Player ID (UID) must be 6 to 14 numeric digits.'),
    nickname: z
      .string()
      .trim()
      .min(2, 'In-game nickname must be at least 2 characters.')
      .max(32, 'In-game nickname cannot exceed 32 characters.'),
    previousLoginMethod: z.enum(LOGIN_METHODS, {
      error: 'Select the previous linked login method.',
    }),
    currentIssue: z.enum(LOGIN_ISSUES, {
      error: 'Select your current login issue.',
    }),
    accountCreatedDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Select an approximate account creation date.'),
    lastLoginDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Select your last successful login date.'),
    contactEmail: z
      .string()
      .trim()
      .min(1, 'Contact email is required.')
      .max(120, 'Contact email cannot exceed 120 characters.')
      .email('Enter a valid email address (for example, player@example.com).'),
    problemDescription: z
      .string()
      .trim()
      .min(30, 'Provide at least 30 characters explaining how access was lost.')
      .max(2000, 'Detailed explanation cannot exceed 2,000 characters.'),
    acknowledgedDisclaimer: z.literal(true, {
      error: 'Please acknowledge the independent assistance disclaimer before submitting.',
    }),
  })
  .superRefine((data, ctx) => {
    const today = todayIso();
    if (data.accountCreatedDate > today) {
      ctx.addIssue({
        code: 'custom',
        path: ['accountCreatedDate'],
        message: 'Account creation date cannot be in the future.',
      });
    }
    if (data.lastLoginDate > today) {
      ctx.addIssue({
        code: 'custom',
        path: ['lastLoginDate'],
        message: 'Last successful login date cannot be in the future.',
      });
    }
    if (
      data.accountCreatedDate &&
      data.lastLoginDate &&
      data.lastLoginDate < data.accountCreatedDate
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['lastLoginDate'],
        message: 'Last login date cannot be earlier than the account creation date.',
      });
    }
  });

export const supportTicketSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Enter your name or player alias (at least 2 characters).')
    .max(80, 'Name cannot exceed 80 characters.'),
  email: z
    .string()
    .trim()
    .min(1, 'Contact email is required.')
    .max(120, 'Email cannot exceed 120 characters.')
    .email('Enter a valid email address.'),
  requestNumber: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => v === '' || /^PMR-[A-Z0-9]{6,10}$/.test(v),
      'Optional request number must match the PMR-XXXXXX format.',
    ),
  uid: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^\d{6,14}$/.test(v),
      'Optional Player ID (UID) must be 6 to 14 numeric digits.',
    ),
  topic: z
    .string()
    .trim()
    .min(3, 'Select a support topic.')
    .max(100, 'Topic cannot exceed 100 characters.'),
  message: z
    .string()
    .trim()
    .min(15, 'Message must be at least 15 characters.')
    .max(2000, 'Message cannot exceed 2,000 characters.'),
});

export const statusLookupSchema = z.object({
  requestNumber: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase())
    .refine(
      (v) => /^PMR-[A-Z0-9]{6,10}$/.test(v),
      'Enter a valid recovery request number (for example, PMR-A1B2C3).',
    ),
  uid: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^\d{6,14}$/.test(v),
      'Optional Player ID (UID) must be 6 to 14 numeric digits.',
    ),
});
