const { z } = require('zod')

const registerSchema = z
  .object({
    accountType: z.enum(['CLIENT', 'ADMIN']).default('CLIENT'),
    companyName: z.string().trim().min(2).max(200).optional(),
    businessType: z.string().trim().min(2).max(80).optional(),
    website: z.string().trim().url().max(300).optional().or(z.literal('')),
    country: z.string().trim().min(2).max(100).optional(),
    fullName: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(255),
    phone: z.string().trim().max(40).optional().or(z.literal('')),
    monthlyVolume: z.string().trim().max(80).optional().or(z.literal('')),
    preferredSettlementCurrency: z.enum(['INR', 'USDT']).default('INR'),
    usdtNetwork: z.enum(['TRC20', 'ERC20', 'BEP20']).optional().or(z.literal('')),
    usdtWalletAddress: z.string().trim().max(300).optional().or(z.literal('')),
    callbackUrl: z.string().trim().url().max(1000).optional().or(z.literal('')),
    password: z.string().min(8).max(128),
    adminRegistrationCode: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.accountType === 'CLIENT') {
      for (const field of ['companyName', 'businessType', 'country']) {
        if (!data[field]) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [field],
            message: `${field} is required for client registration`,
          })
        }
      }
    }
  })

const loginSchema = z.object({
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128),
  portal: z.enum(['CLIENT', 'ADMIN']).default('CLIENT'),
})

module.exports = {
  registerSchema,
  loginSchema,
}
