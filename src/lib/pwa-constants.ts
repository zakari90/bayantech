export const SW_VERSION = "v1.2.1";
export const PAGES_CACHE_NAME = `pages-${SW_VERSION}`;
export const ASSETS_CACHE_NAME = `assets-${SW_VERSION}`;

/** Single source of truth for all pages to precache / track */
export const BASE_PAGES = [
  // Home
  "/",

  // Auth pages
  "/pro/login",

  // Admin pages
  "/pro/admin",
  "/pro/admin/center",
  "/pro/admin/receipts",
  "/pro/admin/schedule",
  "/pro/admin/attendance",
  "/pro/admin/users",
  "/pro/admin/database",

  // Manager pages
  "/pro/manager",
  "/pro/manager/teachers",
  "/pro/manager/students",
  "/pro/manager/receipts",
  "/pro/manager/schedule",

  // Public / Schedule pages
  "/schedule",

  // Free Mode pages
  "/free",
  "/login",
  "/admin",
  "/admin/center",
  "/admin/receipts",
  "/admin/schedule",
  "/admin/users",
  "/admin/database",

  // Water Association Manager pages
  "/waterassociation",
  "/waterassociation/how-it-works",
  "/waterassociation/login",
  "/waterassociation/waterassociationmanager",
  "/waterassociation/waterassociationmanager/members",
  "/waterassociation/waterassociationmanager/readings",
  "/waterassociation/waterassociationmanager/payments",
  "/waterassociation/waterassociationmanager/expenses",
  "/waterassociation/waterassociationmanager/reports",
  "/waterassociation/waterassociationmanager/settings",
] as const;
