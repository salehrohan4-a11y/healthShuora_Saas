import { z } from 'zod';

export const userSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters.'),
  email: z.string().trim().email('Enter a valid email address.'),
  phone: z.string().trim().min(7, 'Enter a valid phone number.'),
  role: z.enum(['owner', 'doctor', 'reception', 'accountant', 'super_admin']),
  status: z.enum(['active', 'invited', 'suspended']),
  permissions: z.array(z.string()),
});

export type UserFormValues = z.infer<typeof userSchema>;
