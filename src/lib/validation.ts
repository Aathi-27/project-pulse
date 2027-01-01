// Server-side input validation (zod). Every API route validates before touching the DB.
import { z } from 'zod';
import { TASK_PRIORITIES, TASK_STATUSES } from './constants';

export const registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required.').max(80),
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string()
    .min(8, 'Password must be at least 8 characters.')
    // bcrypt only reads the first 72 bytes of a password, so anything past
    // that is silently ignored: "…abc" and "…xyz" with the same first 72
    // bytes were accepted as the same password at login. Reject the long
    // ones at registration rather than store a hash that cannot tell them
    // apart. Measured in bytes, not characters, so multi-byte text counts
    // for what it really occupies.
    .refine(
      (value) => new TextEncoder().encode(value).length <= 72,
      'Password must be at most 72 bytes (about 72 characters).',
    ),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export const projectCreateSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required.').max(120),
  description: z.string().trim().max(2000).optional().default(''),
});

export const projectUpdateSchema = z.object({
  name: z.string().trim().min(1, 'Project name is required.').max(120).optional(),
  description: z.string().trim().max(2000).optional(),
});

export const memberAddSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
});

/** A select with no choice sends an empty string, not null. Treating "" as an
 *  assignee id made Prisma reject the write, so creating or editing a task with
 *  the assignee cleared failed with a 500 instead of saving it unassigned. */
const assigneeIdField = z.preprocess((v) => (v === '' ? null : v), z.string().nullable().optional());

export const taskCreateSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required.').max(200),
  description: z.string().trim().max(5000).optional().default(''),
  priority: z.enum(TASK_PRIORITIES).optional().default('MEDIUM'),
  assigneeId: assigneeIdField,
  dueDate: z.string().datetime({ offset: true }).nullable().optional(),
});

export const taskUpdateSchema = z.object({
  title: z.string().trim().min(1, 'Task title is required.').max(200).optional(),
  description: z.string().trim().max(5000).optional(),
  status: z.enum(TASK_STATUSES).optional(),
  priority: z.enum(TASK_PRIORITIES).optional(),
  assigneeId: assigneeIdField,
  dueDate: z.string().datetime({ offset: true }).nullable().optional(),
  position: z.number().finite().optional(),
});

export const commentCreateSchema = z.object({
  text: z.string().trim().min(1, 'Comment cannot be empty.').max(2000),
});
