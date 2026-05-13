// Seed the 3 fixed users with full BNI profiles. Idempotent.
import bcrypt from "bcryptjs";

export type SeedUser = {
  id: string;
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  about_business: string;
};

export const SEED_USERS: SeedUser[] = [
  {
    id: "u_rahul",
    email: "rahul@botpe.com",
    password: "rahul@botpe.com",
    first_name: "Rahul",
    last_name: "Mane",
    about_business: `Founder - BotPe.

I help businesses automate customer communication, sales, support, lead generation, and operations using WhatsApp API, AI automation, chatbots, CRM integrations, web development, and digital marketing.

We build complete customer engagement ecosystems including WhatsApp API solutions, AI chatbots, lead management systems, marketing automation, eCommerce integrations, custom dashboards, mobile apps, and business automation workflows.

Specializations: WhatsApp API, WhatsApp Automation, WhatsApp Business API, AI Chatbot, Customer Support Automation, Lead Generation, CRM Integration, Sales Automation, Marketing Automation, WhatsApp Marketing, Conversational Commerce, Web Development, Mobile App Development, SaaS Development, API Integration, Custom Software Development, ERP Integration, E-commerce Automation, Razorpay Integration, Shopify, WooCommerce, Meta Business Solutions, Broadcast Automation, No-Code Automation, Workflow Automation, Digital Marketing, Landing Pages, Performance Marketing, AI Agents, Bulk Messaging, Cloud Telephony, Analytics Dashboards.

Ideal contact spheres: Digital Marketing Agencies, Software Development Companies, Web Development Companies, Mobile App Developers, CRM Consultants, ERP Providers, IT Service Companies, Branding Agencies, SEO Agencies, Social Media Agencies, SaaS Providers, Business Consultants, Startup Consultants, Cloud Service Providers, Telecom & VoIP Providers, Automation Consultants, Graphic Design Agencies, Performance Marketing Agencies, UI/UX Design Companies, Hosting Providers.

Looking to connect with: eCommerce Store Owners, Chartered Accountants (CA), Financial Service Providers, Event Managers, Doctors & Clinics, Hospitals & Medical Equipment Dealers, Real Estate Companies, Educational Institutes, Manufacturers, Travel Companies, Insurance Advisors, Automobile Dealerships, Builders & Developers, Restaurant Chains, Franchises, Retail Businesses, Coaching Institutes, Logistics Companies, HR & Recruitment Agencies.

Good to connect: IP Lawyers, Traders & Distributors, Startup Consultants, Venture Capital Networks, Business Coaches, Industrial Associations, Chamber of Commerce, Exporters & Importers, Corporate Trainers, Investors, Printing & Packaging Companies, Corporate Event Companies, Tech Communities.

Top problems solved: Businesses missing customer inquiries on WhatsApp; manual follow-ups causing lost sales; no CRM/lead tracking; slow customer support; low lead conversion; lack of automation in sales/support; inefficient comms; scaling conversations without manpower; automating order updates, reminders, invoices, notifications.

Ideal Referral Partner: Digital Marketing Agencies, Web & App Development Companies, CA Firms, Business Consultants, Event Management Companies, Telecom Providers, ERP & CRM Consultants.

Top products/services: WhatsApp API Solutions, AI Chatbots, WhatsApp Automation Systems, CRM & ERP Integrations, Lead Management Platforms, Custom SaaS Development, WhatsApp Marketing Systems, Mobile App Development, Automation Dashboards, eCommerce Automation.`,
  },
  {
    id: "u_sachin",
    email: "sachin@botpe.com",
    password: "sachin@botpe.com",
    first_name: "Sachin",
    last_name: "Nalawade",
    about_business: `Furniture Making Machines Specialist.

We provide advanced furniture making machinery and complete setup solutions for manufacturers and workshops. Machines manufacture office, home, kitchen, school, educational, modular, and custom furniture with high precision.

We support manufacturers with installation, setup guidance, troubleshooting, and operational support.

Specializations: Furniture Making Machines, Woodworking Machinery, CNC Furniture Machines, Modular Furniture Machines, Edge Banding Machines, Panel Saw Machines, Wood Cutting Machines, Furniture Factory Setup, Plywood Cutting Machines, Kitchen Furniture Machinery, Industrial Woodworking Equipment, Furniture Production Setup, Furniture Automation, Carpenter Machinery, CNC Router Machines, Sliding Table Saw, Drilling Machines, Furniture Manufacturing Equipment.

Ideal contact spheres: Plywood Dealers, Interior Designers, Modular Kitchen Designers, Hardware Suppliers, Carpenter Networks, Wood Suppliers, Furniture Showrooms, Architects, Industrial Equipment Dealers, Commercial Contractors, Construction Companies.

Looking to connect with: Furniture Manufacturers, Kitchen Manufacturers, Kitchen Trolley Manufacturers, Carpenters, Plywood Dealers, Interior Contractors, Furniture Factory Owners, Modular Furniture Businesses, Educational Furniture Manufacturers, Office Furniture Manufacturers.

Top problems solved: Most machine-related issues solved over phone support; reduced production time; helps scale furniture production; complete machinery setup guidance; improved manufacturing precision and finishing.

Ideal Referral Partner: Plywood Dealers, Interior Designers, Furniture Material Suppliers.

Top product: Complete Furniture Manufacturing Machine Setup.`,
  },
  {
    id: "u_vrushasen",
    email: "vrushasen@botpe.com",
    password: "vrushasen@botpe.com",
    first_name: "Vrushasen",
    last_name: "Naphade",
    about_business: `Corporate & Institutional Stationery Distributor.

Reputed supplier and distributor of corporate and institutional stationery products serving domestic and international markets. Authorized distributors and stockists for leading brands including Kangaro Industries, Pidilite Industries, and several established manufacturers.

28+ years of experience and a strong logistics network across 18 districts in Maharashtra. Reliable supply for corporates, educational institutions, manufacturing, pharma, and exports. Scalable supply chain management, annual rate contracts, export support, and PAN India distribution.

Specializations: Corporate Stationery, Institutional Stationery, Copier Paper Export, Thermal Paper Rolls, Cable Ties, Industrial Adhesives, Office Supplies, Bulk Stationery Supply, Corporate Procurement, Export Distribution, PAN India Supply, Authorized Distributor, Industrial Consumables, Educational Supplies, Pharmaceutical Supply, Import Export Supply Chain, Kangaro Products, Pidilite Products, Supply Chain Management, Procurement Solutions, B2B Distribution.

Ideal contact spheres: Importers & Exporters, Corporate Procurement Companies, Manufacturing Industries, Pharmaceutical Companies, Educational Institutions, Logistics Companies, Corporate Gifting Companies, Packaging Companies, Industrial Suppliers, Office Infrastructure Providers.

Looking to connect with: Importers / Exporters, Manufacturing Companies, Pharmaceutical Companies, Educational Institutes, Large Corporate Offices, Procurement Heads, Industrial Purchase Managers.

Top problems solved: Standardized pricing across India through annual rate contracts; reliable PAN India product supply; bulk procurement support; consistent quality and timely delivery; scalable sourcing and logistics.

Ideal Referral Partner: Importers / Exporters, Stationery Suppliers for Collaboration, Corporate Gifting Companies, Corporate Event Companies.

Top products: Copier Paper for Export, Staplers, Paper Punch Machines, Cable Ties, Adhesives, Institutional Stationery Products.`,
  },
];

import type { Client } from "@libsql/client";

export async function ensureSeed(client: Client) {
  const existing = await client.execute("SELECT id FROM users");
  const existingIds = new Set(existing.rows.map((r: any) => String(r.id)));
  for (const u of SEED_USERS) {
    if (existingIds.has(u.id)) continue;
    await client.execute({
      sql: "INSERT INTO users (id, email, password_hash, first_name, last_name, about_business, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
      args: [
        u.id,
        u.email,
        bcrypt.hashSync(u.password, 10),
        u.first_name,
        u.last_name,
        u.about_business,
        new Date().toISOString(),
      ],
    });
  }
}
