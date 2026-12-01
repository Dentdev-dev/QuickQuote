import { z } from 'zod';

export const healthResponseSchema = z.object({
  data: z.object({
    status: z.literal('ok'),
    service: z.literal('quickquote-api'),
  }),
});

export type HealthResponse = z.infer<typeof healthResponseSchema>;

const phoneNumberSchema = z
  .string()
  .trim()
  .min(7, 'Enter a phone number customers can call.')
  .max(24, 'Phone number is too long.')
  .regex(/^\+?[0-9\s().-]+$/, 'Use a phone number with digits and standard phone symbols.');

export const ownerRegistrationSchema = z.object({
  fullName: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(128),
  businessName: z.string().trim().min(2).max(80),
  category: z.string().trim().min(2).max(60),
  description: z.string().trim().max(500).default(''),
  phone: phoneNumberSchema,
  city: z.string().trim().min(2).max(80),
  showPhone: z.boolean().default(false),
});

export const ownerLoginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export const ownerAccountSchema = z.object({
  user: z.object({
    id: z.string().uuid(),
    fullName: z.string(),
    email: z.string().email(),
  }),
  business: z.object({
    id: z.string().uuid(),
    name: z.string(),
    slug: z.string(),
    category: z.string(),
    description: z.string(),
    phone: phoneNumberSchema,
    showPhone: z.boolean(),
    city: z.string(),
    status: z.enum(['ACTIVE', 'SUSPENDED']),
  }),
  businessUrl: z.string().url(),
});

export const ownerAccountResponseSchema = z.object({
  data: ownerAccountSchema,
});

export const publicBusinessSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
  category: z.string(),
  description: z.string(),
  city: z.string(),
  phone: phoneNumberSchema.nullable(),
});

export const publicBusinessResponseSchema = z.object({
  data: publicBusinessSchema,
});

export type OwnerRegistrationInput = z.input<typeof ownerRegistrationSchema>;
export type OwnerRegistration = z.infer<typeof ownerRegistrationSchema>;
export type OwnerLoginInput = z.infer<typeof ownerLoginSchema>;
export type OwnerAccount = z.infer<typeof ownerAccountSchema>;
export type PublicBusiness = z.infer<typeof publicBusinessSchema>;

export const customerRegistrationSchema = z.object({
  fullName: z.string().trim().min(2, 'Enter your full name.').max(80),
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: z.string().min(10, 'Use at least 10 characters.').max(128),
});

export const customerLoginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(254),
  password: z.string().min(1, 'Enter your password.').max(128),
});

export const customerAccountSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  email: z.string().email(),
});

export const customerAccountResponseSchema = z.object({ data: customerAccountSchema });

export const customerRequestSchema = z.object({
  contactName: z.string().trim().min(2, 'Enter your name.').max(80),
  email: z.string().trim().email('Enter a valid email address.').max(254),
  phone: phoneNumberSchema,
  serviceName: z.string().trim().min(3, 'Tell the business what you need.').max(100),
  details: z.string().trim().min(15, 'Add a few details so the business can understand the request.').max(3000),
  locationAddress: z.string().trim().max(250, 'Address is too long.').optional().or(z.literal('')),
  preferredDate: z.string().date().optional().or(z.literal('')),
});

export const customerRequestRecordSchema = z.object({
  id: z.string().uuid(),
  reference: z.string(),
  serviceName: z.string(),
  details: z.string(),
  status: z.enum(['NEW', 'REVIEWING', 'ESTIMATE_SENT', 'ACCEPTED', 'DECLINED', 'COMPLETED', 'EXPIRED']),
  createdAt: z.string().datetime(),
  preferredDate: z.string().datetime().nullable(),
  locationAddress: z.string().nullable(),
  archivedAt: z.string().datetime().nullable(),
  business: z.object({
    name: z.string(),
    slug: z.string(),
    category: z.string(),
  }),
  estimate: z.object({
    id: z.string().uuid(),
    reference: z.string(),
    total: z.string(),
    currency: z.string(),
    status: z.enum(['SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED']),
  }).nullable(),
  review: z.object({ rating: z.number().int().min(1).max(5), body: z.string() }).nullable(),
});

export const customerRequestsResponseSchema = z.object({ data: z.array(customerRequestRecordSchema) });

export const customerRequestResponseSchema = z.object({
  data: z.object({
    id: z.string().uuid(),
    reference: z.string(),
    businessName: z.string(),
    createdAt: z.string().datetime(),
    guestRequestUrl: z.string().url().nullable(),
  }),
});

export const estimateItemSchema = z.object({
  description: z.string().trim().min(2).max(160),
  quantity: z.number().positive().max(10000),
  unitPrice: z.string().regex(/^\d+(\.\d{1,2})?$/),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/),
});

export const ownerEstimateSchema = z.object({
  items: z.array(z.object({
    description: z.string().trim().min(2).max(160),
    quantity: z.number().positive().max(10000),
    unitPrice: z.number().min(0).max(1_000_000_000),
  })).min(1).max(40),
  notes: z.string().trim().max(1500).default(''),
});

export const customerEstimateSchema = z.object({
  id: z.string().uuid(),
  reference: z.string(),
  total: z.string(),
  currency: z.string(),
  notes: z.string(),
  items: z.array(estimateItemSchema),
  status: z.enum(['SENT', 'ACCEPTED', 'DECLINED', 'EXPIRED']),
  expiresAt: z.string().datetime(),
  business: z.object({ name: z.string(), slug: z.string(), category: z.string(), city: z.string() }),
  request: z.object({ id: z.string().uuid(), reference: z.string(), serviceName: z.string() }),
});

export const customerEstimatesResponseSchema = z.object({ data: z.array(customerEstimateSchema) });
export const guestEstimateResponseSchema = z.object({ data: customerEstimateSchema });

export type CustomerRegistrationInput = z.input<typeof customerRegistrationSchema>;
export type CustomerLoginInput = z.infer<typeof customerLoginSchema>;
export type CustomerAccount = z.infer<typeof customerAccountSchema>;
export type CustomerRequestInput = z.infer<typeof customerRequestSchema>;
export type CustomerRequestRecord = z.infer<typeof customerRequestRecordSchema>;
export type CustomerEstimate = z.infer<typeof customerEstimateSchema>;

export const requestReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  body: z.string().trim().max(1200).default(''),
});

export const complaintSchema = z.object({
  category: z.enum(['SERVICE_ISSUE', 'SUSPECTED_FRAUD', 'PAYMENT_DISPUTE', 'SAFETY_CONCERN', 'OTHER']),
  description: z.string().trim().min(20, 'Please describe the concern in a little more detail.').max(3000),
});

export const notificationSchema = z.object({
  id: z.string().uuid(),
  type: z.enum(['NEW_REQUEST', 'REQUEST_REMINDER', 'REQUEST_EXPIRED', 'ESTIMATE_REMINDER', 'ESTIMATE_EXPIRED', 'ESTIMATE_RECEIVED', 'ESTIMATE_DECISION', 'JOB_COMPLETED', 'REVIEW_RECEIVED', 'COMPLAINT_UPDATE', 'BUSINESS_STATUS']),
  title: z.string(),
  message: z.string(),
  href: z.string(),
  readAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
});

export const notificationsResponseSchema = z.object({ data: z.array(notificationSchema) });
export type RequestReviewInput = z.infer<typeof requestReviewSchema>;
export type ComplaintInput = z.infer<typeof complaintSchema>;
export type NotificationRecord = z.infer<typeof notificationSchema>;
