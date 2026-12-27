import { z } from "zod";

export const SendWhatsAppSchema = z.object({
  invoice_ids: z.array(z.string().uuid()).min(1).max(100),
  template_id: z.string().uuid().optional().nullable(),
  custom_message: z.string().trim().max(2000).optional().nullable(),
  trigger_type: z.enum(["MANUAL", "BULK"]).default("MANUAL"),
});

export const UpdateRuleSchema = z.object({
  is_enabled: z.boolean(),
  send_window_start: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  send_window_end: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  template_id: z.string().uuid().optional().nullable(),
});

export const CreateTemplateSchema = z.object({
  template_code: z.string().trim().min(2).max(80),
  meta_template_name: z.string().trim().min(2).max(120),
  language_code: z.string().trim().min(2).max(12).default("id"),
  category: z.enum(["UTILITY", "MARKETING", "AUTHENTICATION"]).default("UTILITY"),
  approval_status: z
    .enum(["DRAFT", "PENDING_APPROVAL", "APPROVED", "REJECTED"])
    .default("DRAFT"),
  body_text: z.string().trim().min(5).max(2000),
  variables: z.array(z.string().trim()).default([]),
});
