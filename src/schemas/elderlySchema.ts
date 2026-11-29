import { z } from 'zod'

export const elderlyFormSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters'),
  dateOfBirth: z.string().min(1, 'Date of birth is required'),
  gender: z.enum(['Male', 'Female', 'Other']),
  photoUrl: z.string().url('Must be a valid URL').optional().or(z.literal('')),
  privateAddress: z.string().min(5, 'Private address is required for caregiver records'),
  emergencyContactName: z.string().min(2, 'Emergency contact name is required'),
  emergencyContactPhone: z
    .string()
    .min(7, 'Please provide a valid phone number (e.g. +63 917 123 4567)'),
  assistanceInstructions: z
    .string()
    .min(10, 'Please provide helpful instructions for finders (at least 10 characters)'),
  safetyNotes: z.string().optional(),
})

export type ElderlyFormData = z.infer<typeof elderlyFormSchema>
