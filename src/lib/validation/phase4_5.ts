import { z } from "zod";

export const WarehouseItemCreateSchema = z.object({
  item_code: z.string().trim().min(2, "Item ID wajib diisi").max(64),
  name: z.string().trim().min(2, "Nama perangkat wajib diisi").max(160),
  category_id: z.string().uuid().optional().nullable(),
  brand: z.string().trim().max(80).optional().nullable(),
  model: z.string().trim().max(120).optional().nullable(),
  serial_number: z.string().trim().max(120).optional().nullable(),
  mac_address: z.string().trim().max(64).optional().nullable(),
  stock_quantity: z.coerce.number().int().min(0).default(0),
  min_stock_threshold: z.coerce.number().int().min(0).default(5),
  unit: z.string().trim().min(1).max(20).default("PCS"),
  condition: z.enum(["NEW", "GOOD", "FAIR", "DAMAGED", "RETIRED"]).default("NEW"),
  storage_location: z.string().trim().max(120).optional().nullable(),
  purchase_price: z.coerce.number().min(0).default(0),
  supplier_id: z.string().uuid().optional().nullable(),
  purchase_date: z.string().trim().optional().nullable(),
  status: z
    .enum(["AVAILABLE", "INSTALLED", "RESERVED", "DAMAGED", "MAINTENANCE", "LOST"])
    .default("AVAILABLE"),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const WarehouseItemUpdateSchema = WarehouseItemCreateSchema.partial();

export const WarehouseTransactionSchema = z.object({
  item_id: z.string().uuid("Perangkat tidak valid"),
  transaction_type: z.enum([
    "STOCK_IN",
    "STOCK_OUT",
    "TRANSFER",
    "ADJUSTMENT",
    "OPNAME",
  ]),
  quantity: z.coerce.number().int().min(0, "Jumlah tidak boleh negatif"),
  customer_id: z.string().uuid().optional().nullable(),
  technician_id: z.string().uuid().optional().nullable(),
  from_location: z.string().trim().max(120).optional().nullable(),
  to_location: z.string().trim().max(120).optional().nullable(),
  usage_notes: z.string().trim().max(500).optional().nullable(),
});

export const SupplierCreateSchema = z.object({
  supplier_code: z.string().trim().min(2).max(64),
  name: z.string().trim().min(2).max(160),
  contact_person: z.string().trim().max(120).optional().nullable(),
  phone: z.string().trim().max(40).optional().nullable(),
  email: z.string().trim().email().optional().or(z.literal("")).nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const NetworkDeviceCreateSchema = z.object({
  device_code: z.string().trim().min(2).max(64),
  hostname: z.string().trim().min(2).max(160),
  ip_address: z.string().trim().max(64).optional().nullable(),
  mac_address: z.string().trim().max(64).optional().nullable(),
  device_type: z.enum([
    "OLT",
    "ODC",
    "ODP",
    "ROUTER",
    "SWITCH",
    "ACCESS_POINT",
    "ONT",
    "SERVER",
    "OTHER",
  ]),
  brand: z.string().trim().max(80).optional().nullable(),
  model: z.string().trim().max(120).optional().nullable(),
  location: z.string().trim().max(200).optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  parent_device_id: z.string().uuid().optional().nullable(),
  warehouse_item_id: z.string().uuid().optional().nullable(),
  status: z.enum(["ONLINE", "OFFLINE", "DEGRADED", "MAINTENANCE"]).default("OFFLINE"),
  firmware_version: z.string().trim().max(80).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const NetworkDeviceUpdateSchema = NetworkDeviceCreateSchema.partial();

export const TechnicianCreateSchema = z.object({
  technician_code: z.string().trim().min(2).max(64),
  full_name: z.string().trim().min(2).max(160),
  whatsapp_number: z.string().trim().min(8).max(30),
  work_area: z.string().trim().max(120).optional().nullable(),
  status: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE"]).default("ACTIVE"),
  work_schedule: z.string().trim().max(160).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const TechnicianUpdateSchema = TechnicianCreateSchema.partial();

export const WorkOrderCreateSchema = z.object({
  order_type: z.enum(["INSTALLATION", "MAINTENANCE", "REPAIR", "DISMANTLE"]),
  customer_id: z.string().uuid().optional().nullable(),
  technician_id: z.string().uuid().optional().nullable(),
  scheduled_date: z.string().trim().optional().nullable(),
  status: z
    .enum(["PENDING", "ASSIGNED", "IN_PROGRESS", "COMPLETED", "CANCELLED"])
    .default("PENDING"),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
  description: z.string().trim().min(3, "Deskripsi pekerjaan wajib diisi").max(1000),
  technician_notes: z.string().trim().max(1000).optional().nullable(),
});

export const WorkOrderUpdateSchema = WorkOrderCreateSchema.partial().extend({
  photo_paths: z.array(z.string()).optional(),
});

export const SupportTicketCreateSchema = z.object({
  customer_id: z.string().uuid().optional().nullable(),
  category: z.enum([
    "INTERNET_DOWN",
    "SLOW_CONNECTION",
    "LOS",
    "ROUTER_PROBLEM",
    "FIBER_OPTIC_PROBLEM",
    "BILLING_COMPLAINT",
    "INSTALLATION_REQUEST",
    "OTHER",
  ]),
  priority: z.enum(["LOW", "NORMAL", "HIGH", "CRITICAL"]).default("NORMAL"),
  status: z
    .enum(["OPEN", "IN_PROGRESS", "WAITING", "RESOLVED", "CLOSED"])
    .default("OPEN"),
  subject: z.string().trim().min(3, "Subjek tiket wajib diisi").max(180),
  description: z.string().trim().min(3, "Deskripsi masalah wajib diisi").max(2000),
  assigned_technician_id: z.string().uuid().optional().nullable(),
  resolution_notes: z.string().trim().max(2000).optional().nullable(),
});

export const SupportTicketUpdateSchema = SupportTicketCreateSchema.partial();
