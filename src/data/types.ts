export type Status = 'ACTIVE' | 'PAUSED' | 'DRAFT' | 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED' | 'REVIEW_REQUIRED' | 'APPROVED' | 'SUSPENDED';
export type Platform = { id: number; code: string; name: string; status: 'ACTIVE' | 'DISABLED'; accent: string; initials: string; officialPolicyUrl?: string | null };
export type Category = { id: number; name: string; slug: string; platform: string; services: number; status: 'ACTIVE' | 'DISABLED'; updated: string };
export type Service = { id: number; code: string; name: string; category: string; platform: string; fulfilment: 'MANUAL'; policyStatus: 'APPROVED' | 'REVIEW_REQUIRED' | 'SUSPENDED'; status: 'ACTIVE' | 'PAUSED' | 'DRAFT'; price: number; unit: string; updated: string };
export type Order = { id: string; customer: string; service: string; platform: string; quantity: number; amount: number; status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED'; date: string };
export type Customer = { id: string; name: string; email: string; orders: number; spent: number; status: 'ACTIVE' | 'PENDING_VERIFICATION' | 'BLOCKED'; joined: string };

